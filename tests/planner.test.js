const {
    addTask,
    appendTaskToDate,
    getTasksForDate,
    removeTaskData,
    escapeHtml,
    formatLocalDate,
    timeToMinutes,
    timeTo24Hour,
    calculateStreak,
    getCaloriesForDate,
    addCaloriesToDate,
    fixTime,
} = require("../JavaScript/testedFunctions.js");

function mockForm(values) {
    document.body.innerHTML = Object.entries(values)
        .map(([id, value]) => `<input id="${id}" value="${value}" />`)
        .join("");
}

beforeEach(() => {
    localStorage.clear();
    jest.useFakeTimers("modern");
    jest.setSystemTime(new Date("2025-04-10T12:00:00"));
});

afterAll(() => jest.useRealTimers());

describe("task editing", () => {
    test("editing a task on the same date keeps the other tasks of that day", () => {
        appendTaskToDate("2025-04-10", { title: "A", desc: "", time: "9:00 am", addy: "" });
        appendTaskToDate("2025-04-10", { title: "B", desc: "", time: "10:00 am", addy: "" });
        appendTaskToDate("2025-04-10", { title: "C", desc: "", time: "11:00 am", addy: "" });

        mockForm({ date: "2025-04-10", time: "10:30", location: "", desc: "", title: "B edited" });
        expect(addTask(2, "2025-04-10")).toBe(true);

        const titles = getTasksForDate("2025-04-10").map((t) => t.title);
        expect(titles).toEqual(["A", "B edited", "C"]);
        expect(localStorage.getItem("2025-04-10-taskAmount")).toBe("3");
    });

    test("moving a task to another date removes it from the old date", () => {
        appendTaskToDate("2025-04-10", { title: "A", desc: "", time: "9:00 am", addy: "" });
        appendTaskToDate("2025-04-10", { title: "B", desc: "", time: "10:00 am", addy: "" });

        mockForm({ date: "2025-04-12", time: "10:00", location: "", desc: "", title: "B" });
        addTask(2, "2025-04-10");

        expect(getTasksForDate("2025-04-10").map((t) => t.title)).toEqual(["A"]);
        expect(getTasksForDate("2025-04-12").map((t) => t.title)).toEqual(["B"]);
    });

    test("an incomplete form saves nothing", () => {
        mockForm({ date: "2025-04-10", time: "", location: "", desc: "", title: "No time" });
        expect(addTask(0, "")).toBe(false);
        expect(getTasksForDate("2025-04-10")).toEqual([]);
    });
});

describe("task ordering and counting", () => {
    test("tasks come back earliest first, with 12 am before 12 pm", () => {
        appendTaskToDate("2025-04-10", { title: "Lunch", desc: "", time: "12:00 pm", addy: "" });
        appendTaskToDate("2025-04-10", { title: "Midnight", desc: "", time: "12:15 am", addy: "" });
        appendTaskToDate("2025-04-10", { title: "Evening", desc: "", time: "5:30 pm", addy: "" });
        appendTaskToDate("2025-04-10", { title: "Morning", desc: "", time: "9:00 am", addy: "" });

        expect(getTasksForDate("2025-04-10").map((t) => t.title)).toEqual(["Midnight", "Morning", "Lunch", "Evening"]);
    });

    test("tasks past slot 9 are still found (string vs number comparison bug)", () => {
        for (let i = 1; i <= 12; i++) {
            appendTaskToDate("2025-04-10", { title: `T${i}`, desc: "", time: `${i}:00 pm`, addy: "" });
        }
        expect(getTasksForDate("2025-04-10")).toHaveLength(12);
    });

    test("removing the first task after others were removed keeps the rest", () => {
        ["A", "B", "C"].forEach((title, i) =>
            appendTaskToDate("2025-04-10", { title, desc: "", time: `${i + 1}:00 pm`, addy: "" })
        );
        removeTaskData("2025-04-10", 3);
        expect(getTasksForDate("2025-04-10").map((t) => t.title).sort()).toEqual(["A", "B"]);
    });
});

describe("time helpers", () => {
    test("fixTime handles midnight and noon", () => {
        expect(fixTime("00:05")).toBe("12:05 am");
        expect(fixTime("12:00")).toBe("12:00 pm");
    });

    test("timeToMinutes and timeTo24Hour round-trip", () => {
        expect(timeToMinutes("12:15 am")).toBe(15);
        expect(timeToMinutes("12:00 pm")).toBe(720);
        expect(timeToMinutes("5:30 pm")).toBe(1050);
        expect(timeToMinutes("nonsense")).toBeNull();
        expect(timeTo24Hour("5:30 pm")).toBe("17:30");
        expect(timeTo24Hour("12:15 am")).toBe("00:15");
    });
});

describe("dates", () => {
    test("formatLocalDate uses the local day, not the UTC day", () => {
        // 11:30 pm local would already be tomorrow in UTC for anyone west of Greenwich
        expect(formatLocalDate(new Date(2025, 3, 10, 23, 30))).toBe("2025-04-10");
        expect(formatLocalDate(new Date(2025, 0, 5))).toBe("2025-01-05");
    });
});

describe("escapeHtml", () => {
    test("neutralizes markup typed into a task or meal name", () => {
        expect(escapeHtml(`<img src=x onerror="alert(1)">`)).toBe("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
        expect(escapeHtml(null)).toBe("");
        expect(escapeHtml(5)).toBe("5");
    });
});

describe("streaks", () => {
    const rate = (date, value) => localStorage.setItem(`${date}-stat`, value);

    test("counts consecutive good days ending today", () => {
        rate("2025-04-10", "good");
        rate("2025-04-09", "good");
        rate("2025-04-08", "good");
        expect(calculateStreak()).toBe(3);
    });

    test("an unrated today does not reset the streak", () => {
        rate("2025-04-09", "good");
        rate("2025-04-08", "good");
        expect(calculateStreak()).toBe(2);
    });

    test("a decent or bad today ends the streak", () => {
        rate("2025-04-09", "good");
        rate("2025-04-10", "decent");
        expect(calculateStreak()).toBe(0);
    });

    test("a gap ends the streak", () => {
        rate("2025-04-10", "good");
        rate("2025-04-08", "good");
        expect(calculateStreak()).toBe(1);
    });
});

describe("calories", () => {
    test("adds, subtracts and never drops below zero", () => {
        expect(addCaloriesToDate("2025-04-10", 300)).toBe(300);
        expect(addCaloriesToDate("2025-04-10", -100)).toBe(200);
        expect(addCaloriesToDate("2025-04-10", -500)).toBe(0);
        expect(getCaloriesForDate("2025-04-10")).toBe(0);
        expect(getCaloriesForDate("2030-01-01")).toBe(0);
    });
});
