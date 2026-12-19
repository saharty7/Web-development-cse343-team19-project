
import * as Tooltip from "@radix-ui/react-tooltip";
import Confirm from "./components/Confirm";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

import App from "./App.jsx";
import "./index.css";

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <MotionConfig reducedMotion="user">
          <Tooltip.Provider>
            <Confirm><App /></Confirm>
          </Tooltip.Provider>
          <Toaster position="bottom-right" closeButton visibleToasts={3}
            toastOptions={{ style: {
              "--normal-bg": "rgb(var(--surface))",
              "--normal-text": "rgb(var(--ink))",
              "--normal-border": "rgb(var(--sand))",
              "borderRadius": "14px",
            } }} />
        </MotionConfig>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
