import "@fontsource/baloo-2/500.css";
import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import "@fontsource/hind/400.css";
import "@fontsource/hind/500.css";
import "@fontsource/hind/600.css";
import "@fontsource/kalam/400.css";
import "./styles.css";
import { banner, setupChrome } from "./kit/native";
import { currentScreen, go, onScreenChange } from "./kit/ui";
import { titleScreen } from "./screens/menus";
import { installTestHooks } from "./testhooks";

onScreenChange((s) => {
  void banner(s.banner);
});

// Android back: each screen decides (leave a day, go up a level). On the title screen the
// back gesture closes the app.
history.pushState({ tr: 1 }, "");
window.addEventListener("popstate", () => {
  const s = currentScreen();
  if (s?.back?.()) history.pushState({ tr: 1 }, "");
});

installTestHooks();
setupChrome("#FBF4E6", false)
  .catch((e) => console.warn("chrome", e))
  .finally(() => go(titleScreen()));
