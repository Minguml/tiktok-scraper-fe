"use client"

import { BadgeCheckIcon, ExternalLinkIcon, MessageSquareIcon } from "lucide-react"
import { useState } from "react"

import { DataPagination } from "@/components/data-pagination"
import { VideoCommentsSheet } from "@/components/video-comments-sheet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { usePagination } from "@/hooks/use-pagination"
import { usePoll } from "@/hooks/use-poll"
import { api, type Video } from "@/lib/api"
import { formatCompact, formatDate, formatNumber, truncate } from "@/lib/format"

interface Props {
  jobId: number
  /** Changes when the job finds more videos or comments, so the table reloads. */
  version: unknown
}

/** The job's matching videos, in the order it found them. */
export function VideosTable({ jobId, version }: Props) {
  const pager = usePagination("videos", jobId)
  const { data, error } = usePoll(
    () => api.jobVideos(jobId, pager.offset, pager.pageSize),
    null,
    [jobId, pager.offset, pager.pageSize],
    version,
  )
  const [open, setOpen] = useState<Video | null>(null)

  if (error && !data) return <p className="text-sm text-destructive">{error}</p>
  if (!data) return <Skeleton className="h-40 w-full" />
  if (!data.total) return <p className="text-sm text-muted-foreground">No matching videos yet.</p>

  return (
    <div className="space-y-3">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Video</TableHead>
              <TableHead>Posted</TableHead>
              <TableHead className="text-right">Views</TableHead>
              <TableHead className="text-right">Likes</TableHead>
              <TableHead className="text-right">Comments</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((v) => (
              <TableRow key={v.id}>
                <TableCell className="max-w-md whitespace-normal">
                  <div className="flex items-center gap-1 text-sm font-medium">
                    @{v.author.uniqueId}
                    {v.author.verified && <BadgeCheckIcon className="size-3.5 text-blue-500" />}
                  </div>
                  <p className="text-sm text-muted-foreground">{truncate(v.desc, 160) || "No caption"}</p>
                  {v.hashtags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {v.hashtags.slice(0, 6).map((t) => (
                        <Badge key={t} variant="secondary" className="font-normal">
                          #{t}
                        </Badge>
                      ))}
                      {v.hashtags.length > 6 && (
                        <span className="text-xs text-muted-foreground">+{v.hashtags.length - 6}</span>
                      )}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">{formatDate(v.createTime)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(v.stats.playCount)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCompact(v.stats.diggCount)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  <Tooltip>
                    <TooltipTrigger className="cursor-default">
                      {formatNumber(v.stored_comments)}
                      <span className="text-muted-foreground"> / {formatCompact(v.stats.commentCount)}</span>
                    </TooltipTrigger>
                    <TooltipContent>Saved / total on TikTok (replies included)</TooltipContent>
                  </Tooltip>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label="Show comments"
                      onClick={() => setOpen(v)}
                    >
                      <MessageSquareIcon />
                    </Button>
                    <Button variant="ghost" size="icon" className="size-8" asChild>
                      <a href={v.link} target="_blank" rel="noreferrer" aria-label="Open on TikTok">
                        <ExternalLinkIcon />
                      </a>
                    </Button>
                  </div>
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
      <VideoCommentsSheet video={open} onOpenChange={(o) => !o && setOpen(null)} version={version} />
    </div>
  )
}
