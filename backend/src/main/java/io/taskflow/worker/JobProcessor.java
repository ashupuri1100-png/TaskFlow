package io.taskflow.worker;

import io.taskflow.worker.QueueTransactions.Claim;
import io.taskflow.worker.QueueTransactions.Outcome;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class JobProcessor {
    private static final Logger LOG = LoggerFactory.getLogger(JobProcessor.class);
    private final QueueTransactions queue;
    private final DemoHandlers handlers;

    public JobProcessor(QueueTransactions queue, DemoHandlers handlers) { this.queue = queue; this.handlers = handlers; }

    public boolean processNext() {
        var work = queue.claim();
        if (work.isEmpty()) return false;
        Claim claim = work.get();
        Outcome outcome;
        try {
            // This bean is not transactional. The claim has already committed before the handler runs.
            outcome = Outcome.succeeded(handlers.execute(claim));
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            return true; // The reaper safely records an abandoned attempt after its lease.
        } catch (DemoHandlers.Rejected error) {
            outcome = Outcome.failed(error.getMessage(), error.permanent());
        } catch (RuntimeException error) {
            LOG.warn("Unexpected handler exception for job {}: {}", claim.jobId(), error.getClass().getSimpleName());
            outcome = Outcome.failed("An unexpected worker error occurred.", false);
        }
        if (!queue.resolve(claim, outcome)) LOG.info("Discarded stale result for job {}", claim.jobId());
        return true;
    }
}
