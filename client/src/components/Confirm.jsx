import { useState } from "react";
import { Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { ConfirmContext } from "../hooks/useConfirm";

export default function Confirm({ children }) {
  const [request, setRequest] = useState(null);
  function ask(message, action, accept) {
    setRequest({ message, action, accept });
  }
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Dialog
        open={!!request}
        onOpenChange={(open) => {
          if (!open) setRequest(null);
        }}
      >
        {request && (
          <DialogContent className="max-w-sm">
            <Trash2 className="mb-3 text-red-600" aria-hidden="true" />
            <DialogTitle className="text-lg font-bold">
              {request.message}
            </DialogTitle>
            <DialogDescription className="mt-2 text-sm text-muted">
              This action cannot be undone.
            </DialogDescription>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="button-secondary"
                onClick={() => setRequest(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-full bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700"
                onClick={() => {
                  setRequest(null);
                  request.accept();
                }}
              >
                {request.action}
              </button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </ConfirmContext.Provider>
  );
}
