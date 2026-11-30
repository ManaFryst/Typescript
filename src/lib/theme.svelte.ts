type Choice = "light" | "dark" | null;
const KEY = "typeset:theme";
const ORDER: Choice[] = [null, "light", "dark"];
const NAME = { null: "System", light: "Light", dark: "Dark" } as const;

function read(): Choice {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

class ThemeState {
  choice = $state<Choice>(null);
  systemDark = $state(false);

  get dark() {
    return this.choice ? this.choice === "dark" : this.systemDark;
  }

  get label() {
    const next = ORDER[(ORDER.indexOf(this.choice) + 1) % ORDER.length];
    return `Theme: ${NAME[`${this.choice}`]}. Switch to ${NAME[`${next}`]}`;
  }

  apply() {
    const root = document.documentElement;
    if (this.choice) root.dataset.theme = this.choice;
    else delete root.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", this.dark ? "#121212" : "#fafafa");
  }

  set(choice: Choice) {
    this.choice = choice;
    try {
      if (choice) localStorage.setItem(KEY, choice);
      else localStorage.removeItem(KEY);
    } catch {
      // The choice still applies for this session.
    }
    this.apply();
  }

  cycle() {
    this.set(ORDER[(ORDER.indexOf(this.choice) + 1) % ORDER.length]);
  }

  init() {
    const media = matchMedia("(prefers-color-scheme: dark)");
    this.choice = read();
    this.systemDark = media.matches;
    this.apply();
    const onSystem = (event: MediaQueryListEvent) => {
      this.systemDark = event.matches;
      this.apply();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== KEY) return;
      this.choice = read();
      this.apply();
    };
    media.addEventListener("change", onSystem);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onSystem);
      window.removeEventListener("storage", onStorage);
    };
  }
}

export const theme = new ThemeState();
