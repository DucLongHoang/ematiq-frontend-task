import { Effect } from "effect"
import { Provider, createStore } from "jotai"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "@blueprintjs/core/lib/css/blueprint.css"
import "./index.css"
import { App } from "./App.tsx"
import { runLivePrices } from "./live-prices.ts"

const root = document.getElementById("root")

if (!root) {
  throw new Error("index.html has no #root element")
}

const store = createStore()
Effect.runFork(runLivePrices(store))

createRoot(root).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
)
