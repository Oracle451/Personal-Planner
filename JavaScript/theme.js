// theme.js
// This file manages the theme functionality for iron man planner.
//
// Themes are sets of colors written into CSS custom properties on <html>, so
// every part of the page (including popups and anything added later) picks
// them up without being touched. This file is loaded in <head> so the saved
// theme is applied before the page is first painted.
//
// Key functions:
// - updateTheme: Sets up the theme selector and handles theme changes.
// - setTheme: Loads and applies the selected theme's colors.
// - applyTheme: Writes a color set to the CSS variables.
// - openCustomThemePopup: Displays a popup for editing custom theme colors.
// - handleCustomThemeSubmit: Saves custom theme colors and closes the popup.
// - getFormColors: Extracts colors from the custom theme form.
// - loadCustomTheme: Loads custom theme colors from storage with defaults.

const DEFAULT_THEME = "Deep Ocean";

const THEMES = {
    "Deep Ocean": {
        backgroundColor1: "#0a1a2c",
        backgroundColor2: "#0e2238",
        backgroundColor3: "#0b1d30",
        calendarColor1: "#13304d",
        calendarColor2: "#0a1a2b",
        calendarColor3: "#102840",
        textColor1: "#f3f7fb",
        textColor2: "#d5e2ee",
        textColor3: "#e6eef6",
        accentColor: "#f5a524",
    },
    "Clear Sky": {
        backgroundColor1: "#ffffff",
        backgroundColor2: "#f1f6fa",
        backgroundColor3: "#f8fafc",
        calendarColor1: "#e3edf5",
        calendarColor2: "#eef3f7",
        calendarColor3: "#ffffff",
        textColor1: "#0c2238",
        textColor2: "#223b52",
        textColor3: "#10253a",
        accentColor: "#0369a1",
    },
    "Lavender": {
        backgroundColor1: "#4a3a86",
        backgroundColor2: "#f2edfa",
        backgroundColor3: "#faf8fe",
        calendarColor1: "#e7ddf7",
        calendarColor2: "#f0eaf9",
        calendarColor3: "#ffffff",
        textColor1: "#ffffff",
        textColor2: "#2c2350",
        textColor3: "#241c44",
        accentColor: "#6d4fc7",
    },
    "Spring": {
        backgroundColor1: "#2c5a37",
        backgroundColor2: "#eaf2e5",
        backgroundColor3: "#f8fbf5",
        calendarColor1: "#d8e8d0",
        calendarColor2: "#eaf1e5",
        calendarColor3: "#ffffff",
        textColor1: "#ffffff",
        textColor2: "#233a28",
        textColor3: "#1c3220",
        accentColor: "#be3a63",
    },
    "Crimson": {
        backgroundColor1: "#17171a",
        backgroundColor2: "#212126",
        backgroundColor3: "#1a1a1e",
        calendarColor1: "#2b2b31",
        calendarColor2: "#17171a",
        calendarColor3: "#222227",
        textColor1: "#f6f6f7",
        textColor2: "#e4e4e7",
        textColor3: "#ececee",
        accentColor: "#d1343a",
    },
    "Forest": {
        backgroundColor1: "#10241a",
        backgroundColor2: "#16301f",
        backgroundColor3: "#122a1b",
        calendarColor1: "#1d3d29",
        calendarColor2: "#0f2217",
        calendarColor3: "#173324",
        textColor1: "#f1f7f2",
        textColor2: "#dcebdf",
        textColor3: "#e9f3ec",
        accentColor: "#7bd88f",
    },
};

const COLOR_KEYS = Object.keys(THEMES[DEFAULT_THEME]);

/* ------------------------------------------------------------------------- */
/* Color helpers                                                             */
/* ------------------------------------------------------------------------- */

function isHexColor(value) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

/** Relative luminance of a #rrggbb color (WCAG). */
function colorLuminance(hex) {
    const channels = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a, b) {
    const [light, dark] = [colorLuminance(a), colorLuminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}

/** Dark or white text, whichever is easier to read on the given background. */
function readableOn(hex) {
    return contrastRatio(hex, "#0b1220") >= contrastRatio(hex, "#ffffff") ? "#0b1220" : "#ffffff";
}

/** Keeps only valid #rrggbb values (a loaded save file could contain anything). */
function sanitizeColors(colors) {
    const clean = {};
    COLOR_KEYS.forEach((key) => {
        clean[key] = isHexColor(colors && colors[key]) ? colors[key] : THEMES[DEFAULT_THEME][key];
    });
    return clean;
}

/* ------------------------------------------------------------------------- */
/* Applying themes                                                           */
/* ------------------------------------------------------------------------- */

/**
 * Returns the colors for a theme name. "Custom" reads the saved custom colors.
 */
function getThemeColors(name) {
    if (name === "Custom") return loadCustomTheme();
    return THEMES[name] || THEMES[DEFAULT_THEME];
}

/**
 * Applies the selected theme by loading colors from storage and applying them.
 */
function setTheme() {
    const storedTheme = localStorage.getItem("theme") || DEFAULT_THEME;

    const selector = document.getElementById("themes");
    if (selector) selector.value = storedTheme;

    applyTheme(getThemeColors(storedTheme));
}

/**
 * Applies theme colors by writing them to CSS custom properties.
 * Parameter: {Object} colors - The color scheme to apply.
 */
function applyTheme(colors) {
    const c = sanitizeColors(colors);
    const root = document.documentElement;
    const set = (name, value) => root.style.setProperty(name, value);

    set("--bg-header", c.backgroundColor1);
    set("--bg-sidebar", c.backgroundColor2);
    set("--bg-calendar", c.backgroundColor3);
    set("--cal-head", c.calendarColor1);
    set("--cal-inactive", c.calendarColor2);
    set("--cal-day", c.calendarColor3);
    set("--text-header", c.textColor1);
    set("--text-sidebar", c.textColor2);
    set("--text-calendar", c.textColor3);
    set("--accent", c.accentColor);
    set("--on-accent", readableOn(c.accentColor));

    // Lets the browser draw date pickers, scrollbars and form controls to match
    root.style.colorScheme = colorLuminance(c.backgroundColor3) < 0.3 ? "dark" : "light";
}

/**
 * Sets up the theme selector and updates the theme on change.
 */
function updateTheme() {
    const selector = document.getElementById("themes");
    let previousTheme = localStorage.getItem("theme") || DEFAULT_THEME;

    selector.onchange = () => {
        const selectedTheme = selector.value;

        if (selectedTheme === "Custom") {
            openCustomThemePopup(previousTheme);
        } else {
            localStorage.setItem("theme", selectedTheme);
            setTheme();
            showToast(`Theme set to ${selectedTheme}`);
        }
        previousTheme = localStorage.getItem("theme") || DEFAULT_THEME;
    };
}

/* ------------------------------------------------------------------------- */
/* Custom theme builder                                                      */
/* ------------------------------------------------------------------------- */

function colorField(id, name, label, value) {
    return `
        <label class="color-field" for="${id}">
            <span>${label}</span>
            <input type="color" id="${id}" name="${name}" value="${value}">
        </label>`;
}

/**
 * Opens a popup for custom theme editing.
 * Parameter: {string} fromTheme - Theme whose colors to start from when no custom theme was saved yet.
 */
function openCustomThemePopup(fromTheme) {
    const hasSaved = localStorage.getItem("customTheme") !== null;
    const start = hasSaved ? loadCustomTheme() : getThemeColors(fromTheme || localStorage.getItem("theme") || DEFAULT_THEME);
    const currentColors = sanitizeColors(start);
    const themeBeforeBuilder = fromTheme || localStorage.getItem("theme") || DEFAULT_THEME;
    let saved = false;

    showPopup(
        `
        <h2 class="popup-title">Custom theme</h2>
        <p class="hint">Changes preview as you pick. Nothing is kept until you save.</p>
        <form id="custom-theme-form" class="stack-form">
            <div class="color-grid">
                <fieldset>
                    <legend>Backgrounds</legend>
                    ${colorField("bg1", "backgroundColor1", "Header", currentColors.backgroundColor1)}
                    ${colorField("bg2", "backgroundColor2", "Sidebar", currentColors.backgroundColor2)}
                    ${colorField("bg3", "backgroundColor3", "Calendar", currentColors.backgroundColor3)}
                </fieldset>
                <fieldset>
                    <legend>Calendar</legend>
                    ${colorField("cal1", "calendarColor1", "Weekday row", currentColors.calendarColor1)}
                    ${colorField("cal2", "calendarColor2", "Other months", currentColors.calendarColor2)}
                    ${colorField("cal3", "calendarColor3", "Days", currentColors.calendarColor3)}
                </fieldset>
                <fieldset>
                    <legend>Text</legend>
                    ${colorField("text1", "textColor1", "Header", currentColors.textColor1)}
                    ${colorField("text2", "textColor2", "Sidebar", currentColors.textColor2)}
                    ${colorField("text3", "textColor3", "Calendar", currentColors.textColor3)}
                </fieldset>
                <fieldset>
                    <legend>Accent</legend>
                    ${colorField("accent", "accentColor", "Buttons and highlights", currentColors.accentColor)}
                </fieldset>
            </div>
            <div class="form-actions">
                <button type="button" class="btn btn-ghost" id="custom-theme-cancel">Cancel</button>
                <button type="submit" class="btn btn-primary">Save theme</button>
            </div>
        </form>`,
        { label: "Custom theme", size: "wide" }
    );

    // Closing any other way than saving undoes the preview
    popupCloseHook = () => {
        if (saved) return;
        if (!hasSaved) localStorage.setItem("theme", themeBeforeBuilder);
        setTheme();
    };

    document.getElementById("custom-theme-cancel").addEventListener("click", closePopup);
    document.getElementById("custom-theme-form").addEventListener("submit", (event) => {
        saved = true;
        handleCustomThemeSubmit(event);
    });

    // Live preview as colors change
    document.querySelectorAll("#custom-theme-form input[type='color']").forEach((input) => {
        input.addEventListener("input", () => applyTheme(getFormColors()));
    });
}

/**
 * Handles form submission for saving custom theme.
 */
function handleCustomThemeSubmit(event) {
    event.preventDefault();
    const colors = getFormColors();
    localStorage.setItem("customTheme", JSON.stringify(colors));
    localStorage.setItem("theme", "Custom");
    closePopup();
    setTheme();
    showToast("Custom theme saved");
}

/**
 * Extracts colors from the form.
 */
function getFormColors() {
    return {
        backgroundColor1: document.getElementById("bg1").value,
        backgroundColor2: document.getElementById("bg2").value,
        backgroundColor3: document.getElementById("bg3").value,
        calendarColor1: document.getElementById("cal1").value,
        calendarColor2: document.getElementById("cal2").value,
        calendarColor3: document.getElementById("cal3").value,
        textColor1: document.getElementById("text1").value,
        textColor2: document.getElementById("text2").value,
        textColor3: document.getElementById("text3").value,
        accentColor: document.getElementById("accent").value,
    };
}

/**
 * Loads custom theme from localStorage, with defaults if not set.
 * (Custom themes saved by v1.0 have no accent color; they get the default one.)
 */
function loadCustomTheme() {
    let stored = null;
    try {
        stored = JSON.parse(localStorage.getItem("customTheme"));
    } catch (e) {
        stored = null;
    }
    return sanitizeColors({ ...THEMES[DEFAULT_THEME], ...stored });
}

// Apply the saved theme immediately (this file loads in <head>), so there is no flash of the wrong colors.
try {
    applyTheme(getThemeColors(localStorage.getItem("theme") || DEFAULT_THEME));
} catch (e) {
    /* storage unavailable: CSS defaults are used */
}
