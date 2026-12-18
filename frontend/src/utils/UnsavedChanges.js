// A component with unsaved changes (the data grid) sets a guard; an action that would lose them (another bucket, view,
// page…) goes through whenLeaving, and the guard decides: run it at once, or after asking the user (save / discard).

let guard = null;

// guard: (proceed, cancel) => void; it calls proceed when the action may go on, cancel when the user stays
export const setUnsavedChangesGuard = (newGuard) => {
    guard = newGuard;
    return () => {
        if (guard === newGuard)
            guard = null;
    };
};

export const whenLeaving = (proceed, cancel = () => undefined) => guard != null ? guard(proceed, cancel) : proceed();
