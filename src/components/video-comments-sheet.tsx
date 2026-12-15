"use client"

import { ExternalLinkIcon, HeartIcon } from "lucide-react"

import { DataPagination } from "@/components/data-pagination"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { usePagination } from "@/hooks/use-pagination"
import { usePoll } from "@/hooks/use-poll"
import { api, type Comment, type Video } from "@/lib/api"
import { formatCompact, formatNumber, formatTime, plural } from "@/lib/format"

interface Props {
  video: Video | null
  onOpenChange: (open: boolean) => void
  /** Changes when the job saves more comments, so an open sheet reloads. */
  version?: unknown
}

/** A video's caption, stats and comment threads, in a side panel. */
export function VideoCommentsSheet({ video, onOpenChange, version }: Props) {
  return (
    <Sheet open={video !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-xl">
        {video && <VideoDetail key={video.id} video={video} version={version} />}
      </SheetContent>
    </Sheet>
  )
}

function VideoDetail({ video, version }: { video: Video; version?: unknown }) {
  const pager = usePagination("video-comments", video.id)
  const { data, error } = usePoll(
    () => api.videoComments(video.id, pager.offset, pager.pageSize),
    null,
    [video.id, pager.offset, pager.pageSize],
    version,
  )
  const s = video.stats

  return (
    <>
      <SheetHeader className="space-y-1">
        <SheetTitle>
          {video.author.nickname || `@${video.author.uniqueId}`}{" "}
          <span className="font-normal text-muted-foreground">@{video.author.uniqueId}</span>
        </SheetTitle>
        <SheetDescription>Posted {formatTime(video.createTime)}</SheetDescription>
      </SheetHeader>
      <div className="space-y-3 px-4 pb-4 text-sm">
        {video.desc && <p className="whitespace-pre-wrap">{video.desc}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          <span>{formatCompact(s.playCount)} views</span>
          <span>{formatCompact(s.diggCount)} likes</span>
          <span>{formatCompact(s.commentCount)} comments</span>
          <span>{formatCompact(s.shareCount)} shares</span>
          <span>{formatCompact(s.collectCount)} saves</span>
        </div>
        <Button variant="outline" size="sm" asChild>
          <a href={video.link} target="_blank" rel="noreferrer">
            <ExternalLinkIcon /> Open on TikTok
          </a>
        </Button>
      </div>
      <Separator />
      <div className="flex items-center justify-between px-4 py-3 text-sm">
        <span className="font-medium">Comments</span>
        {data && (
          <span className="text-muted-foreground">
            {plural(data.total, "thread")} · {formatNumber(data.total_with_replies)} saved in all
          </span>
        )}
      </div>
      <ScrollArea className="min-h-0 flex-1 px-4">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {!data && !error && <Skeleton className="h-40 w-full" />}
        {data && !data.items.length && (
          <p className="text-sm text-muted-foreground">No comments saved for this video.</p>
        )}
        <div className="space-y-4 pb-4">
          {data?.items.map((c) => (
            <div key={c.cid} className="space-y-3">
              <CommentBody comment={c} />
              {c.replies.length > 0 && (
                <div className="ml-4 space-y-3 border-l pl-4">
                  {c.replies.map((r) => (
                    <CommentBody key={r.cid} comment={r} />
                  ))}
                </div>
              )}
              {c.reply_total > c.replies.length && (
                <p className="ml-8 text-xs text-muted-foreground">
                  {formatNumber(c.reply_total - c.replies.length)} more{" "}
                  {c.reply_total - c.replies.length === 1 ? "reply on TikTok wasn't" : "replies on TikTok weren't"} saved.
                </p>
              )}
            </div>
          ))}
        </div>
      </ScrollArea>
      {data && data.total > 0 && (
        <div className="border-t p-4">
          <DataPagination
            total={data.total}
            page={pager.page}
            pageSize={pager.pageSize}
            onPageChange={pager.setPage}
            onPageSizeChange={pager.setPageSize}
          />
        </div>
      )}
    </>
  )
}

export function CommentBody({ comment }: { comment: Comment }) {
  return (
    <div className="space-y-1 text-sm">
      <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">
          {comment.author_nickname || comment.author_unique_id || "Unknown"}
        </span>
        {comment.author_unique_id && <span>@{comment.author_unique_id}</span>}
        <span>{formatTime(comment.create_time)}</span>
        {comment.digg_count > 0 && (
          <span className="inline-flex items-center gap-1">
            <HeartIcon className="size-3" /> {formatCompact(comment.digg_count)}
          </span>
        )}
        {comment.parent_cid && <Badge variant="outline">Reply</Badge>}
      </div>
      <p className="whitespace-pre-wrap break-words">{comment.text}</p>
    </div>
  )
}
