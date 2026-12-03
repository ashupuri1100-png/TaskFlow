package io.taskflow.scheduler;

import io.taskflow.config.WorkerProperties;
import io.taskflow.worker.*;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.util.concurrent.*;

@Component
@ConditionalOnProperty(name = "taskflow.worker.enabled", havingValue = "true")
public class WorkerScheduler {
    private static final Logger LOG = LoggerFactory.getLogger(WorkerScheduler.class);
    private final JobProcessor processor;
    private final QueueTransactions queue;
    private final ExecutorService executor;
    private final Semaphore slots;
    private final int capacity;
    private volatile boolean stopping;

    public WorkerScheduler(WorkerProperties config, JobProcessor processor, QueueTransactions queue) {
        this.processor = processor;
        this.queue = queue;
        capacity = config.threads();
        slots = new Semaphore(capacity);
        executor = Executors.newFixedThreadPool(capacity, Thread.ofPlatform().name("taskflow-worker-", 1).factory());
    }

    @Scheduled(fixedDelayString = "${taskflow.worker.poll-ms}")
    public void dispatch() {
        // At most one submission per idle slot; an empty queue never produces unbounded tasks.
        for (int i = 0; i < capacity && !stopping && slots.tryAcquire(); i++) {
            try {
                executor.execute(() -> {
                    try { if (!stopping) processor.processNext(); }
                    catch (RuntimeException error) { LOG.warn("Background queue operation failed: {}", error.getClass().getSimpleName()); }
                    finally { slots.release(); }
                });
            } catch (RejectedExecutionException error) {
                slots.release();
                if (!stopping) throw error;
            }
        }
    }

    @Scheduled(fixedDelayString = "${taskflow.worker.reap-ms}")
    public void recover() { if (!stopping) queue.reapExpired(); }

    @PreDestroy
    public void stop() {
        stopping = true;
        executor.shutdown();
        try {
            if (!executor.awaitTermination(15, TimeUnit.SECONDS)) executor.shutdownNow();
        } catch (InterruptedException error) {
            executor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }
}
