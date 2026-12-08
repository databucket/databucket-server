package pl.databucket.server.service;

import org.springframework.dao.PessimisticLockingFailureException;

/**
 * Runs again an operation PostgreSQL aborted as the victim of a deadlock. Only for operations that are a transaction
 * of their own (called from outside it, e.g. from a controller) and can simply be repeated: deleting a bucket,
 * clearing or deleting a project. The lock order of BucketDropLock avoids the usual deadlocks of those, not every one
 * (e.g. a transaction that read "tags" before writing to a bucket being dropped).
 */
public final class DeadlockRetry {

    static final int ATTEMPTS = 3;

    public interface Action {
        void run() throws Exception;
    }

    private DeadlockRetry() {
    }

    public static void run(Action action) throws Exception {
        for (int attempt = 1; ; attempt++) {
            try {
                action.run();
                return;
            } catch (PessimisticLockingFailureException e) {
                if (attempt == ATTEMPTS)
                    throw e;
            }
        }
    }
}
