package io.taskflow.worker;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.*;
import org.springframework.stereotype.Component;
import java.math.BigDecimal;

@Component
public class DemoHandlers {
    public static class Rejected extends Exception {
        private final boolean permanent;
        public Rejected(String message, boolean permanent) { super(message); this.permanent = permanent; }
        public boolean permanent() { return permanent; }
    }

    public JsonNode execute(QueueTransactions.Claim claim) throws InterruptedException, Rejected {
        JsonNode payload = claim.payload();
        int duration = integer(payload, "durationMs", 380, 0, 2000);
        int failures = integer(payload, "failuresBeforeSuccess", 0, 0, 10);
        JsonNode scenarioNode = payload.path("scenario");
        if (!scenarioNode.isMissingNode() && !scenarioNode.isTextual()) throw new Rejected("scenario must be a string.", true);
        String scenario = scenarioNode.asText("success");
        if (!scenario.equals("success") && !scenario.equals("retryable") && !scenario.equals("permanent")) {
            throw new Rejected("scenario must be success, retryable, or permanent.", true);
        }
        Thread.sleep(duration);
        if ("permanent".equals(scenario)) throw new Rejected("Simulated permanent failure requested by payload.", true);
        if ("retryable".equals(scenario) || claim.cycleAttempt() <= failures) {
            throw new Rejected("Simulated transient failure requested by payload.", false);
        }
        ObjectNode result = JsonNodeFactory.instance.objectNode().put("simulated", true);
        return switch (claim.type()) {
            case EMAIL -> result.put("message", "Email delivery simulated; no email was sent.");
            case REPORT -> result.put("message", "Report generation simulated.")
                .put("sections", payload.path("sections").isArray() ? payload.path("sections").size() : 1);
            case DATA_PROCESSING -> {
                JsonNode values = payload.path("values");
                if (!values.isMissingNode() && !values.isArray()) throw new Rejected("values must be an array of numbers.", true);
                BigDecimal sum = BigDecimal.ZERO;
                for (JsonNode value : values) {
                    if (!value.isNumber() || !Double.isFinite(value.doubleValue()) || Math.abs(value.doubleValue()) > 1e12) {
                        throw new Rejected("values must contain finite numbers between -1e12 and 1e12.", true);
                    }
                    sum = sum.add(BigDecimal.valueOf(value.doubleValue()));
                }
                yield result.put("message", "Data processing simulated.").put("count", values.size()).put("sum", sum);
            }
        };
    }

    private static int integer(JsonNode payload, String name, int fallback, int min, int max) throws Rejected {
        JsonNode node = payload.path(name);
        if (node.isMissingNode()) return fallback;
        if (!node.isIntegralNumber() || !node.canConvertToInt() || node.intValue() < min || node.intValue() > max) {
            throw new Rejected(name + " must be an integer from " + min + " to " + max + ".", true);
        }
        return node.intValue();
    }
}
