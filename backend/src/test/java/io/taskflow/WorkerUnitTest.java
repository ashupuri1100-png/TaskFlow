package io.taskflow;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import io.taskflow.enums.JobType;
import io.taskflow.worker.*;
import org.junit.jupiter.api.Test;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class WorkerUnitTest {
    @Test void calculatesExponentialBackoffWithACap() {
        var base = Duration.ofSeconds(5);
        var cap = Duration.ofSeconds(18);
        assertThat(Backoff.delay(1, base, cap)).isEqualTo(base);
        assertThat(Backoff.delay(2, base, cap)).isEqualTo(Duration.ofSeconds(10));
        assertThat(Backoff.delay(3, base, cap)).isEqualTo(cap);
    }

    @Test void workerPersistsRetryableHandlerFailure() throws Exception {
        var queue = mock(QueueTransactions.class);
        var handler = mock(DemoHandlers.class);
        var claim = new QueueTransactions.Claim(UUID.randomUUID(), UUID.randomUUID(), JobType.EMAIL, JsonNodeFactory.instance.objectNode(), 1);
        when(queue.claim()).thenReturn(Optional.of(claim));
        when(handler.execute(claim)).thenThrow(new DemoHandlers.Rejected("Temporary demo error", false));
        when(queue.resolve(claim, QueueTransactions.Outcome.failed("Temporary demo error", false))).thenReturn(true);
        assertThat(new JobProcessor(queue, handler).processNext()).isTrue();
        verify(queue).resolve(claim, QueueTransactions.Outcome.failed("Temporary demo error", false));
    }
}
