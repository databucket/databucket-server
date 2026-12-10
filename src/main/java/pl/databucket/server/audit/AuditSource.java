package pl.databucket.server.audit;

import java.util.concurrent.Callable;

/**
 * The source of the audit events of work that a request started but a thread of its own does (e.g. a dataset
 * import): without it they would be SYSTEM, as there is no request in that thread.
 */
public final class AuditSource {

    private static final ThreadLocal<String> SOURCE = new ThreadLocal<>();

    private AuditSource() {
    }

    /** The source of the current request (WEB, API, MCP), to be given to {@link #call} in another thread. */
    public static String current() {
        return AuditContext.source();
    }

    /** Runs the work with the source of the request that started it. */
    public static <T> T call(String source, Callable<T> work) throws Exception {
        String before = SOURCE.get();
        SOURCE.set(source);
        try {
            return work.call();
        } finally {
            if (before == null)
                SOURCE.remove();
            else
                SOURCE.set(before);
        }
    }

    static String get() {
        return SOURCE.get();
    }
}
