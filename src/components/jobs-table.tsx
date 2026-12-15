"use client"

import Link from "next/link"

import { DataPagination } from "@/components/data-pagination"
import { StatusBadge } from "@/components/status-badge"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { usePagination } from "@/hooks/use-pagination"
import type { Job } from "@/lib/api"
import { formatNumber, formatTime, jobTitle, SOURCE_LABEL } from "@/lib/format"

interface Props {
  jobs: Job[]
  /** localStorage key for this table's rows-per-page, e.g. "jobs" or "recent-jobs". */
  tableKey: string
  error?: string | null
  loading?: boolean
}

export function JobsTable({ jobs, tableKey, error, loading }: Props) {
  const pager = usePagination(tableKey)

  if (error) return <p className="text-sm text-destructive">{error}</p>
  if (loading && !jobs.length) return <Skeleton className="h-24 w-full" />
  if (!jobs.length) return <p className="text-sm text-muted-foreground">No jobs yet.</p>

  const visible = jobs.slice(pager.offset, pager.offset + pager.pageSize)

  return (
    <div className="space-y-3">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">#</TableHead>
              <TableHead>Looking for</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Looked at</TableHead>
              <TableHead className="text-right">Matched</TableHead>
              <TableHead className="text-right">Comments</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((job) => (
              <TableRow key={job.id}>
                <TableCell>
                  <Link href={`/jobs/${job.id}`} className="font-medium hover:underline">
                    {job.id}
                  </Link>
                </TableCell>
                <TableCell className="max-w-72">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{SOURCE_LABEL[job.source]}</Badge>
                    <Link href={`/jobs/${job.id}`} className="truncate hover:underline">
                      {jobTitle(job)}
                    </Link>
                  </div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={job.status} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(job.scanned)}
                  <span className="text-muted-foreground"> / {formatNumber(job.params.max_videos)}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(job.matched)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {job.params.include_comments ? formatNumber(job.comments) : "—"}
                </TableCell>
                <TableCell className="text-muted-foreground">{formatTime(job.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <DataPagination
        total={jobs.length}
        page={pager.page}
        pageSize={pager.pageSize}
        onPageChange={pager.setPage}
        onPageSizeChange={pager.setPageSize}
      />
    </div>
  )
}
