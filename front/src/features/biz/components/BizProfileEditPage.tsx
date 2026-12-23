'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/common/Primitives';
import { LoadingState } from '@/components/common/LoadingState';
import styled from '@emotion/styled';
import { useQueryClient } from '@tanstack/react-query';
import { generated } from '@semochal/api-client';
import { BizOrgProfile } from '@/components/biz/BizOrgProfile';
import { BizContent, useBizHref } from '@/components/biz/BizShell';
import { colors as c, mobileFontSize } from '@/styles/design';
import { useToast } from '@/components/common/Toast';
import { AD_IMAGE_PRESETS, compressToWebP, formatBytes } from '@/lib/image-compression';
import { apiErrorMessage } from '@/lib/api-error';
import { clearFormDraft, readFormDraft, useFormDraftSaver } from '@/lib/form-draft';
import { useFileUpload } from '@/lib/upload';

type UploadedImage = { fileId: string; previewUrl: string };
type ImageKind = 'banner' | 'logo';

// 프로필 초안은 텍스트 필드만 저장한다 — 이미지는 선택 즉시 업로드되므로 제외한다.
type ProfileDraft = {
  name: string;
  address: string;
  phone: string;
  email: string;
};

const isProfileDraft = (value: unknown): value is ProfileDraft => {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.name === 'string' &&
    typeof v.address === 'string' &&
    typeof v.phone === 'string' &&
    typeof v.email === 'string'
  );
};

function useExistingImageUrl(fileId?: string | null): string | null {
  const query = generated.useGetFile(fileId ?? '', { query: { enabled: !!fileId } });
  return query.data?.status === 200 ? (query.data.data.url ?? null) : null;
}

export function BizProfileEditPage() {
  const hrefOf = useBizHref();
  const toast = useToast();
  const queryClient = useQueryClient();
  const businessQuery = generated.useFindMyBusiness();
  const business = businessQuery.data?.status === 200 ? businessQuery.data.data : undefined;
  const businessLoadError = businessQuery.isError;

  const [form, setForm] = useState({ name: '', address: '', phone: '', email: '' });
  const [initialized, setInitialized] = useState(false);
  const [bannerImage, setBannerImage] = useState<UploadedImage | null>(null);
  const [logoImage, setLogoImage] = useState<UploadedImage | null>(null);
  const [uploading, setUploading] = useState<ImageKind | null>(null);
  const [saveError, setSaveError] = useState(false);
  // 저장 성공 후에는 초안 저장기를 멈춰, 남아 있는 디바운스가 지워진 초안을 다시 쓰지 않게 한다.
  const [saved, setSaved] = useState(false);
  const previewUrls = useRef(new Set<string>());

  const existingBannerUrl = useExistingImageUrl(business?.bannerImageFileId);
  const existingLogoUrl = useExistingImageUrl(business?.logoImageFileId);
  const existingImages: Record<ImageKind, string | null> = {
    banner: existingBannerUrl,
    logo: existingLogoUrl,
  };

  const uploadFile = useFileUpload();
  const updateBusiness = generated.useUpdateBusiness();

  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // business는 한 번만 로드되면 되고, 이후 로컬 편집 상태가 진실의 원천이므로
  // refetch로 다시 값이 오더라도 사용자가 입력 중인 form을 덮어쓰지 않는다.
  useEffect(() => {
    if (business && !initialized) {
      // 서버값이 도착한 시점에 한 번만 초안을 복원한다 — 초안이 서버값보다 우선한다.
      const draft = readFormDraft<ProfileDraft>(`biz-profile:${business.id}`, isProfileDraft);
      // business는 라우트 진입 시 한 번만 조회되는 외부 API 동기화이며,
      // 이후 form은 로컬 편집 상태가 진실의 원천이다.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm(
        draft
          ? {
              name: draft.name,
              address: draft.address,
              phone: draft.phone,
              email: draft.email,
            }
          : {
              name: business.name ?? '',
              address: business.address ?? '',
              phone: business.phone ?? '',
              email: business.email ?? '',
            },
      );
      setInitialized(true);
    }
  }, [business, initialized]);

  // 서버에서 불러온 값을 baseline으로 둬, 손대지 않은 폼은 초안을 남기지 않는다.
  const serverBaseline = useMemo<ProfileDraft | undefined>(
    () =>
      business
        ? {
            name: business.name ?? '',
            address: business.address ?? '',
            phone: business.phone ?? '',
            email: business.email ?? '',
          }
        : undefined,
    [business],
  );
  const draftValue = useMemo<ProfileDraft>(
    () => ({
      name: form.name,
      address: form.address,
      phone: form.phone,
      email: form.email,
    }),
    [form],
  );

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  // 로컬 object URL은 미리보기에만 쓰고, 서버에는 presign/finalize로 받은 파일 id만 별도 상태로 전송한다.
  const uploadImage = async (kind: ImageKind, file: File) => {
    if (uploading) return;
    setUploading(kind);
    let image: Awaited<ReturnType<typeof compressToWebP>> | undefined;
    try {
      image = await compressToWebP(
        file,
        kind === 'banner' ? AD_IMAGE_PRESETS.hero : AD_IMAGE_PRESETS.gallery,
      );
      // compressToWebP는 항상 image/webp로 재인코딩한다.
      const { fileId } = await uploadFile(image.file, {
        bucket: 'public',
        contentType: 'image/webp',
      });

      const previous = kind === 'banner' ? bannerImage : logoImage;
      if (previous) {
        URL.revokeObjectURL(previous.previewUrl);
        previewUrls.current.delete(previous.previewUrl);
      }
      previewUrls.current.add(image.previewUrl);
      const next = { fileId, previewUrl: image.previewUrl };
      if (kind === 'banner') setBannerImage(next);
      else setLogoImage(next);
      toast.success(
        '업로드 되었습니다',
        `성공적으로 업로드 되었습니다. (${formatBytes(image.originalSize)} → ${formatBytes(image.compressedSize)})`,
      );
    } catch {
      if (image) URL.revokeObjectURL(image.previewUrl);
      toast.error('업로드 실패', '이미지 업로드에 실패했어요. 재시도해주세요');
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    if (!business) return;
    setSaveError(false);
    try {
      await updateBusiness.mutateAsync({
        id: business.id,
        data: {
          ...form,
          ...(bannerImage ? { bannerImageFileId: bannerImage.fileId } : {}),
          ...(logoImage ? { logoImageFileId: logoImage.fileId } : {}),
        },
      });
      // 저장에 성공했으므로 초안을 지우고 저장기를 멈춘다.
      setSaved(true);
      clearFormDraft(`biz-profile:${business.id}`);
      await queryClient.invalidateQueries({ queryKey: generated.getFindMyBusinessQueryKey() });
      window.location.href = hrefOf('/profile');
    } catch (error) {
      setSaveError(true);
      toast.error(
        '저장 실패',
        apiErrorMessage(error, '기업 정보를 저장하지 못했어요. 잠시 후 다시 시도해주세요'),
      );
    }
  };

  const fileInput = (kind: ImageKind) => (
    <input
      type="file"
      accept="image/*"
      hidden
      aria-label={kind === 'banner' ? '배너 이미지 선택' : '로고 이미지 선택'}
      disabled={uploading !== null || updateBusiness.isPending}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void uploadImage(kind, file);
      }}
    />
  );

  if (!initialized && businessQuery.isPending)
    return (
      <BizContent>
        <LoadingState label="기업 정보를 불러오는 중입니다." />
      </BizContent>
    );
  if (!business || businessLoadError)
    return (
      <BizContent>
        <p role="alert">
          {apiErrorMessage(businessQuery.error, '기업 정보를 불러오지 못했습니다.')}
        </p>
      </BizContent>
    );
  return (
    <BizContent style={{ gap: 32 }}>
      {/* business 로드·초안 복원 전에는 저장기를 렌더링하지 않는다 — 빈 폼이 초안을 덮어쓰는 것을 막는다. */}
      {initialized && business && !saved ? (
        <DraftSaver
          draftKey={`biz-profile:${business.id}`}
          value={draftValue}
          baseline={serverBaseline}
        />
      ) : null}
      <Actions>
        <Button
          tone="plain"
          type="button"
          onClick={() => (window.location.href = hrefOf('/profile'))}
        >
          취소
        </Button>
        <Button
          type="button"
          disabled={updateBusiness.isPending || uploading !== null}
          onClick={() => void save()}
        >
          {updateBusiness.isPending ? '저장 중…' : '저장'}
        </Button>
      </Actions>
      {/* TODO: Figma 하단 플로팅 툴바(링크·텍스트·파일·레이아웃·이미지)로 contentBlocks 편집 — 블록 에디터 미구현 */}
      <BizOrgProfile
        bannerUrl={bannerImage?.previewUrl ?? existingImages.banner}
        logoUrl={logoImage?.previewUrl ?? existingImages.logo}
        bannerInput={fileInput('banner')}
        logoInput={fileInput('logo')}
        name={
          <InlineInput
            aria-label="기업명"
            value={form.name}
            onChange={update('name')}
            style={{ fontSize: mobileFontSize(24), fontWeight: 600 }}
          />
        }
        address={
          <InlineInput aria-label="주소" value={form.address} onChange={update('address')} />
        }
        phone={<InlineInput aria-label="전화번호" value={form.phone} onChange={update('phone')} />}
        email={
          <InlineInput
            aria-label="이메일"
            type="email"
            value={form.email}
            onChange={update('email')}
          />
        }
      />
      {saveError && <p role="alert">저장하지 못했습니다.</p>}
    </BizContent>
  );
}

/** useFormDraftSaver를 조건에 따라 끄기 위한 래퍼 — 훅은 조건적으로 부를 수 없어 렌더링 여부로 제어한다. */
function DraftSaver({
  draftKey,
  value,
  baseline,
}: {
  draftKey: string;
  value: unknown;
  baseline: unknown;
}) {
  useFormDraftSaver(draftKey, value, { baseline });
  return null;
}

const Actions = styled.div({ display: 'flex', justifyContent: 'flex-end', gap: 8 });
const InlineInput = styled.input({
  width: 360,
  border: `0.5px solid ${c.gray200}`,
  borderRadius: 6,
  padding: '4px 6px',
  background: 'transparent',
  font: 'inherit',
  color: 'inherit',
  '&:hover': { background: c.gray50 },
  '&:focus': { outline: 'none', borderColor: c.gray300, background: c.white },
});
