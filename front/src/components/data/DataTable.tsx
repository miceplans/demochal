'use client';

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useState } from 'react';
import styled from '@emotion/styled';
import { EmptyState } from '@/components/common/Primitives';
import { ScrollRail } from '@/components/ui/ScrollRail';

interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
}

// Generic sortable data table for admin / business screens.
// Columns are declared per page via TanStack Table's ColumnDef.
export function DataTable<TData>({ data, columns }: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table은 메모이즈할 수 없는 함수를 돌려줘 React Compiler가 이 컴포넌트를 건너뛴다(의도된 사용).
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <ScrollRail as={TableWrapper}>
      <Table>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <Th
                    key={header.id}
                    sortable={header.column.getCanSort()}
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                    {/* 단일 화살표를 회전 전환해 asc/desc 토글을 끊김 없이 보여준다. */}
                    {sorted ? (
                      <SortMark dir={sorted === 'asc' ? 'asc' : 'desc'} aria-hidden="true">
                        ▲
                      </SortMark>
                    ) : null}
                  </Th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <EmptyRow>
              <td colSpan={columns.length}>
                <EmptyState width={160} />
              </td>
            </EmptyRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <Td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</Td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </ScrollRail>
  );
}

const TableWrapper = styled.div`
  width: 100%;
  overflow-x: auto;
  border: 0.5px solid ${(p) => p.theme.colors.gray[200]};
  border-radius: 10px;
  background: ${(p) => p.theme.colors.background};
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: calc(14px + var(--mobile-font-bump, 0px));
`;

const Th = styled.th<{ sortable?: boolean }>`
  text-align: left;
  padding: 12px 14px;
  background: ${(p) => p.theme.colors.gray[100]};
  color: ${(p) => p.theme.colors.gray[700]};
  font-weight: 600;
  white-space: nowrap;
  cursor: ${(p) => (p.sortable ? 'pointer' : 'default')};
  border-bottom: 0.5px solid ${(p) => p.theme.colors.gray[200]};
`;

const SortMark = styled.span<{ dir: 'asc' | 'desc' }>`
  display: inline-block;
  margin-left: 2px;
  transform: rotate(${(p) => (p.dir === 'desc' ? '180deg' : '0deg')});
  transition: transform 0.2s ease;
`;

const Td = styled.td`
  padding: 12px 14px;
  border-bottom: 0.5px solid ${(p) => p.theme.colors.gray[100]};
  color: ${(p) => p.theme.colors.gray[900]};
  white-space: nowrap;
`;

const EmptyRow = styled.tr`
  td {
    padding: 0 14px;
  }
`;
