'use client';

import { useMemo, useState } from 'react';
import styled from '@emotion/styled';
import { generated } from '@semochal/api-client';
import { Modal } from '@/components/common/Feedback';
import { Button } from '@/components/common/Primitives';
import { colors as c } from '@/styles/design';
import { textStyle } from '@/styles/typography';
import { downloadCsv } from '@/lib/csv';
import { AdminPageTitle, FilterBar, SearchFilter, SelectFilter } from './parts';
import { ReportLogTable } from './ReportLogTable';
import { DownloadIcon } from './AdminIcons';

type ReportFilters = NonNullable<Parameters<typeof generated.listAdminReports>[0]>;

const targetTypeLabel: Record<string, string> = {
  challenge: '공모전',
  team: '팀 모집',
  award: '수상작',
  user: '프로필',
};
const statusLabel: Record<string, string> = { open: '대기', resolved: '승인', dismissed: '거부' };

export function AdminReportsScreen() {
  const [exportOpen, setExportOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [targetType, setTargetType] = useState('');
  const [status, setStatus] = useState('');
  const params = useMemo(
    () => ({
      q: query || undefined,
      targetType: (targetType || undefined) as ReportFilters['targetType'],
      status: (status || undefined) as ReportFilters['status'],
    }),
    [query, status, targetType],
  );
  const reportsQuery = generated.useListAdminReports(params);
  const closeExport = () => setExportOpen(false);
  const downloadReports = () => {
    const headers = ['콘텐츠명', '신고 유형', '등록기관', '신고요약', '상태', '신고자', '신고일시'];
    const rows = (reportsQuery.data?.data ?? []).map((report) => [
      report.content ?? '',
      targetTypeLabel[report.targetType ?? ''] ?? report.targetType ?? '',
      report.org ?? '',
      report.summary ?? '',
      statusLabel[report.status ?? ''] ?? report.status ?? '',
      report.reporter ?? '',
      report.reportedAt ? new Date(report.reportedAt).toLocaleString('ko-KR') : '',
    ]);
    downloadCsv('semochal-reports.csv', headers, rows);
    closeExport();
  };

  return (
    <>
      <TitleRow>
        <AdminPageTitle>신고 처리</AdminPageTitle>
        <Button tone="plain" type="button" onClick={() => setExportOpen(true)}>
          <DownloadIcon />
          내보내기
        </Button>
      </TitleRow>
      <FilterBar>
        <SearchFilter
          placeholder="콘텐츠명/기관명 검색"
          label="콘텐츠명/기관명 검색"
          value={query}
          onChange={setQuery}
        />
        <SelectFilter
          label="신고 유형"
          options={['공모전', '팀 모집', '수상작', '프로필']}
          value={targetTypeLabel[targetType] ?? ''}
          onChange={(value) =>
            setTargetType(
              { 공모전: 'challenge', '팀 모집': 'team', 수상작: 'award', 프로필: 'user' }[value] ??
                '',
            )
          }
        />
        <SelectFilter
          label="상태"
          options={['대기', '승인', '거부']}
          value={statusLabel[status] ?? ''}
          onChange={(value) =>
            setStatus({ 대기: 'open', 승인: 'resolved', 거부: 'dismissed' }[value] ?? '')
          }
        />
      </FilterBar>
      <ReportLogTable params={params} />
      {exportOpen && (
        <Modal open title="CSV 파일로 다운로드" onClose={closeExport} width={416}>
          <ModalContent>
            <ExcelLogo src="/assets/microsoft/exel.webp" alt="Excel" />
            <ModalText>현재 필터가 적용된 신고 목록을 CSV 파일로 저장합니다.</ModalText>
          </ModalContent>
          <ModalActions>
            <Button tone="plain" type="button" onClick={closeExport}>
              취소
            </Button>
            <Button type="button" onClick={downloadReports}>
              다운로드
            </Button>
          </ModalActions>
        </Modal>
      )}
    </>
  );
}

const TitleRow = styled.div({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
});

const ModalContent = styled.div({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  textAlign: 'center',
});
const ExcelLogo = styled.img({ width: 64, height: 64, objectFit: 'contain' });
const ModalText = styled.p({ margin: '16px 0 0', color: c.gray500, ...textStyle.body });
const ModalActions = styled.div({
  display: 'flex',
  justifyContent: 'center',
  gap: 8,
});
