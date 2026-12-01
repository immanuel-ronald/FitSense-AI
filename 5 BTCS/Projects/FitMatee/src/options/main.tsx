import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MeasurementEditor } from "../components/MeasurementEditor";
import "../popup/style.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MeasurementEditor />
  </StrictMode>,
);
