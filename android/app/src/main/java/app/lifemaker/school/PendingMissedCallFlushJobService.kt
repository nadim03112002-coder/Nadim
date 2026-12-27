package app.lifemaker.school

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

class PendingMissedCallFlushJobService : JobService() {

    override fun onStartJob(params: JobParameters?): Boolean {
        val appCtx = applicationContext
        if (!AppPrefs.isSimMissedCallBotEnabled(appCtx) || AppPrefs.getPendingSimMissedCalls(appCtx).isEmpty()) {
            jobFinished(params, false)
            return false
        }
        SimMissedCallBotDispatcher.flushPendingQueue(appCtx) { hasRemaining ->
            jobFinished(params, hasRemaining)
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean {
        return AppPrefs.getPendingSimMissedCalls(applicationContext).isNotEmpty()
    }

    companion object {
        private const val JOB_ID = 7419

        fun schedule(context: Context, minLatencyMs: Long = 1500L) {
            val appCtx = context.applicationContext
            if (!AppPrefs.isSimMissedCallBotEnabled(appCtx)) return
            if (AppPrefs.getPendingSimMissedCalls(appCtx).isEmpty()) return
            try {
                val scheduler = appCtx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler
                    ?: return
                val component = ComponentName(appCtx, PendingMissedCallFlushJobService::class.java)
                val info = JobInfo.Builder(JOB_ID, component)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .setMinimumLatency(minLatencyMs.coerceAtLeast(1000L))
                    .setBackoffCriteria(20_000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                    .build()
                scheduler.schedule(info)
            } catch (_: Exception) {}
        }

        fun scheduleDelayed(context: Context, delayMs: Long) {
            schedule(context, delayMs.coerceAtLeast(60_000L))
        }

        fun scheduleIfPending(context: Context) {
            val appCtx = context.applicationContext
            if (AppPrefs.getPendingSimMissedCalls(appCtx).isNotEmpty()) {
                schedule(appCtx, 2000L)
            }
        }
    }
}
