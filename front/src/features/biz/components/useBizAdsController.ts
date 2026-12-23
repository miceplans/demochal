'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  isContestPlacement,
  periodPrices,
  type AdPeriodPrices,
  type AdPeriodUnit,
} from '@/components/ads/AdPlacementPreview.logic';
import type {
  AdContestPlacement,
  AdPlacement,
  AdPreviewView,
  AdProductPlacement,
} from '@/components/ads/AdPlacementPreview';
import type { AdContest } from '@/components/ads/AdContestList';
import { generated } from '@semochal/api-client';
import { toDateKey } from '@/lib/date';
import { CROPPED_AD_IMAGE_PRESETS, compressToWebP, formatBytes } from '@/lib/image-compression';
import type { CompressedAdImage } from '@/lib/image-compression';
import { useToast } from '@/components/common/Toast';
import {
  adPeriodEnd,
  adNeedsContent,
  adStatusLabel,
  canStartAd,
  extractErrorMessage,
  firstAvailableAdStart,
  isAdEnded,
} from './BizAdsPage.logic';
import type { Ad, AdsScreen, SelectedAd } from './BizAdsPage.logic';
import { requestKcpNaverPayPayment } from '@/lib/kcp';
import { useFileUpload } from '@/lib/upload';
import {
  isBizPaymentEnabled,
  PAYMENTS_DISABLED_DESCRIPTION,
  PAYMENTS_DISABLED_TITLE,
} from '@/lib/payments-gate';
import {
  clearAdPaymentDraft,
  readAdPaymentDraft,
  saveAdPaymentDraft,
  type AdPaymentDraft,
} from '@/lib/ad-payment-draft';

// 광고 관리 화면의 상태·쿼리·액션을 한곳에 모은 컨트롤러 훅.
// 화면(목록/상품/결제/광고명) 컴포넌트는 이 훅이 돌려주는 값만 받아 렌더링한다.
export function useBizAdsController({ adId }: { adId?: string } = {}) {
  // 광고 목록은 TanStack Query가 한 번만 불러오고, 실패 시 재시도는 refetch로만 한다.
  // 오류 토스트는 전역 QueryCache onError가 담당한다(401은 제외).
  const queryClient = useQueryClient();
  const contractsQuery = generated.useListMyAds();
  const contracts = contractsQuery.data?.status === 200 ? contractsQuery.data.data : [];
  const contractsLoading = contractsQuery.isPending;
  const contractsError = contractsQuery.isError;
  const updateAdMutation = generated.useUpdateAd();
  const createAdMutation = generated.useCreateAd();
  const updateAdContentMutation = generated.useUpdateAdContent();
  const uploadFile = useFileUpload();
  const cancelOrderMutation = generated.useCancelOrder();
  // 실시간 갱신은 UserShell의 알림 SSE 스트림이 목록 쿼리를 invalidate하므로 폴링하지 않는다.
  const notificationsQuery = generated.useListMyNotifications();
  const priceNotices = (notificationsQuery.data?.data ?? []).filter(
    (item) => item.type === 'ad_price_changed',
  );
  const [pausingId, setPausingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPlacement, setUploadPlacement] = useState<AdPlacement | null>(null);
  const [uploadedImages, setUploadedImages] = useState<Partial<Record<AdPlacement, string>>>({});
  const [uploadedFileIds, setUploadedFileIds] = useState<Partial<Record<AdPlacement, string>>>({});
  // 결제 완료 후 내용(이미지·광고명) 등록을 기다리는 광고.
  const [contentAd, setContentAd] = useState<Ad | null>(null);
  const [draftContent, setDraftContent] = useState<{
    placement: AdPlacement;
    imageFileId: string;
    title: string;
    landingUrl?: string;
  } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [nameModalPlacement, setNameModalPlacement] = useState<AdPlacement | null>(null);
  // 공모전 카드 광고(AI 추천·전체 챌린지)는 이미지·광고명 대신 공모전을 고른다. 값은 고르는 중인 위치다.
  const [contestPickerPlacement, setContestPickerPlacement] = useState<AdContestPlacement | null>(
    null,
  );
  const [adContest, setAdContest] = useState<
    (AdContest & { placement: AdContestPlacement }) | null
  >(null);
  const [adName, setAdName] = useState('');
  const [adLink, setAdLink] = useState('');
  const previewUrls = useRef<Set<string>>(new Set());
  const draftGeneration = useRef(0);
  const toast = useToast();

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  const pauseAd = async (ad: Ad) => {
    if (ad.status !== 'active' || pausingId) return;
    setPausingId(ad.id);
    try {
      await updateAdMutation.mutateAsync({ id: ad.id, data: { status: 'paused' } });
      await queryClient.invalidateQueries({ queryKey: generated.getListMyAdsQueryKey() });
      toast.success('광고를 중단했습니다.');
    } catch {
      // 전역 MutationCache onError 토스트가 실패를 알린다.
    } finally {
      setPausingId(null);
    }
  };
  const deleteAdMutation = generated.useDeleteAd();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deleteAd = async (ad: Ad) => {
    if (ad.status !== 'preparing' || deletingId) return;
    setDeletingId(ad.id);
    try {
      await deleteAdMutation.mutateAsync({ id: ad.id });
      await queryClient.invalidateQueries({ queryKey: generated.getListMyAdsQueryKey() });
      toast.success('결제 대기 광고를 삭제했습니다.');
    } catch {
      // 전역 MutationCache onError 토스트가 실패를 알린다.
    } finally {
      setDeletingId(null);
    }
  };
  const [view, setView] = useState<AdPreviewView>('pc');
  const [screen, setScreen] = useState<AdsScreen>('manage');
  const [selectedAd, setSelectedAd] = useState<SelectedAd | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentStart, setPaymentStart] = useState(() => toDateKey(new Date()));
  const [paymentPeriod, setPaymentPeriod] = useState<AdPeriodUnit>('day');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [calendarViewMonth, setCalendarViewMonth] = useState(() => new Date());
  const datePickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 결제 초안은 새 광고 신청용이라 목록에서만 복원한다. 광고별 상세는 새 신청을 시작하지 않는다.
    const draft = adId ? null : readAdPaymentDraft();
    if (!draft) return;
    // Defer restoration until after hydration so the server and first browser render match.
    queueMicrotask(() => {
      setDraftContent(draft);
      setUploadedFileIds({ [draft.placement]: draft.imageFileId });
      setAdName(draft.title);
      setAdLink(draft.landingUrl ?? '');
      setNameModalPlacement(draft.placement);
      setScreen('products');
    });
  }, [adId]);
  // 광고 자리에 보이는 가격을 서버 상품 가격과 맞춘다. 실패 시 미리보기의 fallback 가격을 쓴다.
  const productsQuery = generated.useListAdProducts();
  const prices: Partial<Record<AdProductPlacement, AdPeriodPrices>> = {};
  for (const product of productsQuery.data?.data ?? []) {
    if (product.placement !== 'team') {
      prices[product.placement] = periodPrices(product);
    }
  }
  const openPayment = async (
    placement: AdProductPlacement,
    contest?: AdContest,
  ): Promise<boolean> => {
    const generation = draftGeneration.current;
    try {
      // 결제창을 열 때는 캐시된 값 대신 최신 단가/예약 현황을 다시 조회한다.
      const { data: products } = await generated.listAdProducts();
      if (generation !== draftGeneration.current) return false;
      const product = products.find((item) => item.placement === placement);
      if (!product) throw new Error('상품 없음');
      // 공모전 광고는 접수 마감일까지만 게재할 수 있다.
      const start = firstAvailableAdStart(
        product.reservedPeriods,
        toDateKey(new Date()),
        'day',
        contest && toDateKey(new Date(contest.endDate)),
      );
      if (!start) {
        toast.error(
          '예약할 수 있는 날짜가 없습니다',
          '공모전 접수 마감일 전에 비어 있는 광고 기간이 없어요.',
        );
        return false;
      }
      setSelectedAd({
        placement,
        contest,
        // 광고명·이미지·링크는 결제 후에 등록한다. 결제 단계에서는 상품명만 쓴다.
        name: product.name,
        product,
      });
      setPaymentStart(start);
      setPaymentPeriod('day');
      setDatePickerOpen(false);
      setPaymentOpen(true);
      return true;
    } catch (error) {
      toast.error('광고 상품 정보를 불러오지 못했습니다', extractErrorMessage(error));
      return false;
    }
  };
  const paymentEnd = adPeriodEnd(paymentStart, paymentPeriod);
  const paymentPrices = selectedAd ? periodPrices(selectedAd.product) : null;
  const paymentAmount = paymentPrices?.[paymentPeriod] ?? 0;
  const reserved = selectedAd?.product.reservedPeriods ?? [];
  const lastAdDate = selectedAd?.contest && toDateKey(new Date(selectedAd.contest.endDate));
  const canStartOn = (dateKey: string, period = paymentPeriod) =>
    canStartAd(dateKey, period, reserved, lastAdDate);
  // 기간을 바꾸면 고른 시작일을 유지하되, 그날부터 기간 전체를 넣을 수 없으면 가장 이른 날로 옮긴다.
  const startForPeriod = (period: AdPeriodUnit) =>
    canStartOn(paymentStart, period)
      ? paymentStart
      : firstAvailableAdStart(reserved, toDateKey(new Date()), period, lastAdDate);
  // 가격 0은 서버와 같이 판매하지 않는 기간으로 본다.
  const canSelectPeriod = (period: AdPeriodUnit) =>
    (paymentPrices?.[period] ?? 0) > 0 && startForPeriod(period) !== null;
  const selectPeriod = (period: AdPeriodUnit) => {
    const start = startForPeriod(period);
    if (!start || !canSelectPeriod(period)) return;
    setPaymentPeriod(period);
    setPaymentStart(start);
  };

  const placementOfAd = (ad: Ad): AdPlacement | null => {
    const placement = (productsQuery.data?.data ?? []).find(
      (product) => product.id === ad.productId,
    )?.placement;
    return placement === 'hero' || placement === 'gallery' ? placement : null;
  };

  // 작성 중이던 업로드·광고명·결제 상태를 비운다. 늦게 끝난 요청은 generation으로 무시한다.
  const resetEditor = () => {
    draftGeneration.current += 1;
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current.clear();
    setContentAd(null);
    setDraftContent(null);
    setUploadPlacement(null);
    setUploadedImages({});
    setUploadedFileIds({});
    setAdName('');
    setAdLink('');
    setNameModalPlacement(null);
    setContestPickerPlacement(null);
    setAdContest(null);
    setSelectedAd(null);
    setPaymentOpen(false);
    setDatePickerOpen(false);
  };

  const openProducts = () => {
    resetEditor();
    clearAdPaymentDraft();
    setScreen('products');
  };

  // 결제 완료 광고의 이미지·광고명 등록/수정 단계로 들어간다. 새 계약·결제는 만들지 않는다.
  const startContent = (ad: Ad) => {
    const placement = placementOfAd(ad);
    if (!placement) return;
    resetEditor();
    setContentAd(ad);
    setUploadPlacement(placement);
    if (ad.imageFileId && ad.imageUrl) {
      // 이미 등록된 광고는 기존 내용을 채워, 이미지를 다시 올리지 않고도 광고명·링크를 바꿀 수 있다.
      setUploadedFileIds({ [placement]: ad.imageFileId });
      setAdName(ad.title);
      setAdLink(ad.landingUrl ?? '');
      setNameModalPlacement(placement);
    }
    setScreen('products');
  };

  const handleSelectPlacement = (placement: AdProductPlacement) => {
    if (isContestPlacement(placement)) {
      // 결제 완료 광고의 이미지를 등록하는 중에는 새 상품을 고르지 않는다.
      if (!contentAd) setContestPickerPlacement(placement);
      return;
    }
    // 새 광고는 이미지·광고명을 먼저 입력하고, 결제 완료 광고는 기존 콘텐츠 등록 흐름을 따른다.
    if (!contentAd) {
      setUploadPlacement(placement);
      return;
    }
    if (placementOfAd(contentAd) === placement) {
      setUploadPlacement((current) => (current === placement ? null : placement));
    }
  };

  const submitContest = async (contest: AdContest) => {
    if (!contestPickerPlacement) return;
    setAdContest({ ...contest, placement: contestPickerPlacement });
    if (await openPayment(contestPickerPlacement, contest)) setContestPickerPlacement(null);
  };

  const handleImagePicked = async (placement: AdPlacement, file: File): Promise<void> => {
    if (contentAd && placementOfAd(contentAd) !== placement) {
      toast.error('결제를 완료한 광고만 이미지를 등록할 수 있습니다.');
      return;
    }
    const generation = draftGeneration.current;
    setProcessing(true);
    let image: CompressedAdImage | undefined;
    try {
      image = await compressToWebP(file, CROPPED_AD_IMAGE_PRESETS[placement]);
      // compressToWebP는 항상 image/webp로 재인코딩한다.
      const { fileId } = await uploadFile(image.file, {
        bucket: 'public',
        contentType: 'image/webp',
      });

      if (generation !== draftGeneration.current) {
        URL.revokeObjectURL(image.previewUrl);
        return;
      }

      const previous = uploadedImages[placement];
      if (previous) {
        URL.revokeObjectURL(previous);
        previewUrls.current.delete(previous);
      }
      previewUrls.current.add(image.previewUrl);
      setUploadedImages((current) => ({ ...current, [placement]: image!.previewUrl }));
      setUploadedFileIds((current) => ({ ...current, [placement]: fileId }));
      setUploadPlacement(null);
      toast.success(
        '업로드 되었습니다',
        `성공적으로 업로드 되었습니다. (${formatBytes(image.originalSize)} → ${formatBytes(image.compressedSize)})`,
      );
      // 등록된 광고의 이미지를 바꾸는 중이면 기존 광고명·링크를 유지한다.
      if (!contentAd?.imageUrl) {
        setAdName('');
        setAdLink('');
      }
      setNameModalPlacement(placement);
    } catch {
      if (image) URL.revokeObjectURL(image.previewUrl);
      toast.error('업로드 실패', '업로드에 실패했어요. 재시도해주세요');
    } finally {
      setProcessing(false);
    }
  };
  const submitContent = async (placement: AdPlacement) => {
    if (submitting) return;
    const imageFileId = uploadedFileIds[placement];
    if (!imageFileId) {
      toast.error('이미지를 먼저 업로드해 주세요.');
      return;
    }
    const link = adLink.trim();
    // 홈 캐러셀은 http(s)만 랜딩으로 쓴다 — 나머지 스킴은 여기서 막는다.
    if (link && !/^https?:\/\//i.test(link)) {
      toast.error(
        '링크 주소를 확인해주세요',
        'http:// 또는 https://로 시작하는 주소만 등록할 수 있어요',
      );
      return;
    }

    if (!contentAd) {
      const draft: AdPaymentDraft = {
        placement,
        imageFileId,
        title: adName.trim(),
        landingUrl: link || undefined,
      };
      setDraftContent(draft);
      saveAdPaymentDraft(draft);
      const opened = await openPayment(placement);
      if (opened) setNameModalPlacement(null);
      return;
    }

    setSubmitting(true);
    try {
      await updateAdContentMutation.mutateAsync({
        id: contentAd.id,
        data: { imageFileId, title: adName.trim(), landingUrl: link || undefined },
      });
      await queryClient.invalidateQueries({ queryKey: generated.getListMyAdsQueryKey() });
      toast.success('광고가 등록되었습니다.');
      setNameModalPlacement(null);
      setContentAd(null);
      setUploadPlacement(null);
      setUploadedFileIds({});
      setScreen('manage');
    } catch (error) {
      toast.error('광고 등록에 실패했습니다', extractErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };
  const submitReservation = async () => {
    if (!selectedAd || submitting) return;
    if (!isBizPaymentEnabled()) {
      toast.error(PAYMENTS_DISABLED_TITLE, PAYMENTS_DISABLED_DESCRIPTION);
      return;
    }
    if (!canStartOn(paymentStart)) {
      toast.error('선택한 기간에는 광고할 수 없습니다. 시작일을 다시 골라 주세요.');
      return;
    }
    setSubmitting(true);
    try {
      const draft =
        !contentAd && draftContent?.placement === selectedAd.placement ? draftContent : null;
      const created = await createAdMutation.mutateAsync({
        data: {
          productId: selectedAd.product.id,
          startDate: paymentStart,
          period: paymentPeriod,
          expectedPrice: paymentAmount,
          ...(selectedAd.contest
            ? { challengeId: selectedAd.contest.id, title: selectedAd.contest.title }
            : {}),
          ...(draft
            ? {
                title: draft.title,
                imageFileId: draft.imageFileId,
                ...(draft.landingUrl ? { landingUrl: draft.landingUrl } : {}),
              }
            : {}),
        },
      });
      if (created.status !== 201) throw new Error('예상하지 못한 응답입니다.');
      if (!created.data.order) throw new Error('결제 주문을 생성하지 못했습니다.');
      try {
        // 광고 상품은 토스가 아니라 KCP 네이버페이 결제창으로만 결제한다(토스는 광고 업종 입점 불가).
        const started = await requestKcpNaverPayPayment({
          orderId: created.data.order.id,
          amount: created.data.order.amount,
          orderName: created.data.order.name,
          flow: 'ad',
        });
        if (!started)
          throw new Error('결제창을 열 수 없습니다. 결제 클라이언트 키 설정을 확인해 주세요.');
      } catch (error) {
        // SDK 초기화나 결제창 진입이 실패하면 이 주문이 날짜를 계속 점유하지 않게 한다.
        await cancelOrderMutation.mutateAsync({ id: created.data.order.id }).catch(() => {});
        throw error;
      }
      // 결제창을 연 시점에는 아직 결제가 확정되지 않았다. 완료/실패 안내는 결제 후 이동하는
      // /payments/success(서버 승인) · /payments/fail 페이지가 맡으므로 여기서 화면을 전환하지 않는다.
      await queryClient.invalidateQueries({ queryKey: generated.getListMyAdsQueryKey() });
    } catch (error) {
      toast.error('광고 계약 신청에 실패했습니다', extractErrorMessage(error));
      try {
        const { data: products } = await generated.listAdProducts();
        const product = products.find((item) => item.id === selectedAd.product.id);
        if (product) setSelectedAd({ ...selectedAd, product });
      } catch {
        /* Refreshing product info is best-effort; the toast above already reported the failure. */
      }
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!datePickerOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (datePickerRef.current && !datePickerRef.current.contains(event.target as Node)) {
        setDatePickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [datePickerOpen]);

  const toggleDatePicker = () => {
    if (!datePickerOpen) setCalendarViewMonth(new Date(`${paymentStart}T00:00:00`));
    setDatePickerOpen(!datePickerOpen);
  };

  const handleStartSelect = (date: Date | undefined) => {
    if (!date) return;
    setPaymentStart(toDateKey(date));
    setDatePickerOpen(false);
  };

  const isEnded = (ad: Ad) => isAdEnded(ad, toDateKey(new Date()));
  const needsContent = (ad: Ad) => adNeedsContent(ad, placementOfAd(ad), toDateKey(new Date()));
  const statusLabel = (ad: Ad) => adStatusLabel(ad, needsContent(ad), toDateKey(new Date()));
  const canEdit = (ad: Ad) =>
    (ad.status === 'active' || ad.status === 'paused') &&
    !isEnded(ad) &&
    placementOfAd(ad) !== null;

  return {
    // 목록 화면
    contracts,
    contractsLoading,
    contractsError,
    refetchContracts: contractsQuery.refetch,
    priceNotices,
    canEdit,
    pausingId,
    deletingId,
    pauseAd,
    deleteAd,
    isEnded,
    needsContent,
    statusLabel,
    productNameOf: (ad: Ad) =>
      (productsQuery.data?.data ?? []).find((product) => product.id === ad.productId)?.name ?? null,
    // 화면 전환과 상품 선택
    screen,
    setScreen,
    openProducts,
    startContent,
    view,
    setView,
    prices,
    uploadPlacement,
    uploadedImages,
    processing,
    handleSelectPlacement,
    handleImagePicked,
    // 결제 팝업
    paymentOpen,
    setPaymentOpen,
    selectedAd,
    paymentAmount,
    paymentPrices,
    paymentPeriod,
    selectPeriod,
    canSelectPeriod,
    canStartOn,
    reserved,
    paymentStart,
    paymentEnd,
    datePickerOpen,
    calendarViewMonth,
    setCalendarViewMonth,
    datePickerRef,
    toggleDatePicker,
    handleStartSelect,
    draftContent,
    submitting,
    submitReservation,
    // 공모전 선택 모달(공모전 카드 광고)
    contestPickerPlacement,
    setContestPickerPlacement,
    adContest,
    submitContest,
    // 광고명 모달
    nameModalPlacement,
    setNameModalPlacement,
    adName,
    setAdName,
    adLink,
    setAdLink,
    submitContent,
  };
}

export type BizAdsController = ReturnType<typeof useBizAdsController>;
