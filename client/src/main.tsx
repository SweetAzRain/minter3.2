// client/src/main.tsx
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// === Добавить сюда ===
if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
  window.Telegram.WebApp.ready();
  // Опционально: можно сразу расширить viewport для полноэкранного режима
  // window.Telegram.WebApp.expand();
  console.log('Telegram WebApp initialized in main.tsx');
}
// === Конец добавления ===

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(<App />);
} else {
  console.error("Failed to find the root element");
}
