"use client"

import { DownloadIcon, ExternalLinkIcon, HeartIcon, SearchIcon } from "lucide-react"
import { useState } from "react"

import { DataPagination } from "@/components/data-pagination"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { usePagination } from "@/hooks/use-pagination"
import { usePoll } from "@/hooks/use-poll"
import { useThrottled } from "@/hooks/use-throttled"
import { api } from "@/lib/api"
import { formatCompact, formatTime, plural } from "@/lib/format"

interface Props {
  jobId: number
  /** Changes when the job saves more comments, so the table reloads. */
  version: unknown
}

/** Every comment and reply of the job in one list, with a search box. */
export function CommentsTable({ jobId, version }: Props) {
  const [search, setSearch] = useState("")
  const q = useThrottled(search.trim(), 400)
  const pager = usePagination("comments", [jobId, q])
  const { data, error } = usePoll(
    () => api.jobComments(jobId, { offset: pager.offset, limit: pager.pageSize, q: q || undefined }),
    null,
    [jobId, q, pager.offset, pager.pageSize],
    version,
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-64 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search comments (accents and capitals ignored)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {data && (
          <span className="text-sm text-muted-foreground">
            {plural(data.total, q ? "match" : "comment", q ? "matches" : "comments")}
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              <DownloadIcon /> {q ? "Export matches" : "Export comments"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <a href={api.commentsExportUrl(jobId, "csv", q || undefined)} download>
                CSV (opens in Excel)
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={api.commentsExportUrl(jobId, "json", q || undefined)} download>
                JSON
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {error && !data && <p className="text-sm text-destructive">{error}</p>}
      {!data && !error && <Skeleton className="h-40 w-full" />}
      {data && !data.total && (
        <p className="text-sm text-muted-foreground">{q ? "No comments match." : "No comments saved yet."}</p>
      )}
      {data && data.total > 0 && (
        <>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Comment</TableHead>
                  <TableHead>Author</TableHead>
                  <TableHead className="text-right">Likes</TableHead>
                  <TableHead>Posted</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((c) => (
                  <TableRow key={c.cid}>
                    <TableCell className="max-w-lg whitespace-normal">
                      <div className={c.parent_cid ? "border-l-2 pl-3" : undefined}>
                        {c.parent_cid && (
                          <Badge variant="outline" className="mb-1">
                            Reply
                          </Badge>
                        )}
                        <p className="break-words">{c.text}</p>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {c.author_nickname || c.author_unique_id || "Unknown"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <HeartIcon className="size-3 text-muted-foreground" />
                        {formatCompact(c.digg_count)}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{formatTime(c.create_time)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="size-8" asChild>
                        <a href={c.video_link} target="_blank" rel="noreferrer" aria-label="Open the video on TikTok">
                          <ExternalLinkIcon />
                        </a>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <DataPagination
            total={data.total}
            page={pager.page}
            pageSize={pager.pageSize}
            onPageChange={pager.setPage}
            onPageSizeChange={pager.setPageSize}
          />
        </>
      )}
    </div>
  )
}
