import { NewJobForm } from "@/components/new-job-form"
import { RecentJobs } from "@/components/recent-jobs"

export default function HomePage() {
  return (
    <div className="space-y-10">
      <NewJobForm />
      <RecentJobs />
    </div>
  )
}
