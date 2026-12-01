import { afterEach, describe, expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithIntl } from "@/test/render-with-intl";
import { NearestClubs, type NearestClubCard } from "./nearest-clubs";

/** «أقرب نادٍ» (plan Task 10, decision 2): nothing without clubs, filters, nearest-first ordering,
 *  and a refused location that leaves the list as it was. */

const text = (ar: string, en: string) => ({ ar, en });

const club = (name: string, emirate: [string, string], latitude: number, longitude: number, extra: Partial<NearestClubCard> = {}): NearestClubCard => ({
  name: text(name, name),
  emirate: text(...emirate),
  disciplines: [text("السرعة", "Sprints")],
  ageCodes: ["U16"],
  latitude,
  longitude,
  phone: null,
  whatsapp: null,
  website: null,
  ...extra,
});

const CLUBS = [
  club("نادي دبي", ["دبي", "Dubai"], 25.2, 55.27, { ageCodes: ["U18"] }),
  club("نادي الشارقة", ["الشارقة", "Sharjah"], 25.34, 55.42, { disciplines: [text("الرمي", "Throws")] }),
  club("نادي أبوظبي", ["أبوظبي", "Abu Dhabi"], 24.45, 54.38),
];

/** Abu Dhabi city. */
const HERE = { coords: { latitude: 24.47, longitude: 54.37 } };

const mockGeolocation = (answer: (ok: PositionCallback, fail: PositionErrorCallback) => void) =>
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: answer },
  });

const names = () => screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent);

afterEach(() => {
  Reflect.deleteProperty(navigator, "geolocation");
});

describe("NearestClubs", () => {
  it("draws nothing for no clubs", () => {
    const { container } = renderWithIntl(<NearestClubs clubs={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps the given order until a location is known", () => {
    renderWithIntl(<NearestClubs clubs={CLUBS} />);
    expect(names()).toEqual(["نادي دبي", "نادي الشارقة", "نادي أبوظبي"]);
  });

  it("orders the clubs nearest first once the location is shared", () => {
    mockGeolocation((ok) => ok(HERE as GeolocationPosition));
    renderWithIntl(<NearestClubs clubs={CLUBS} />);
    fireEvent.click(screen.getByRole("button", { name: "استخدم موقعي" }));
    expect(names()).toEqual(["نادي أبوظبي", "نادي دبي", "نادي الشارقة"]);
    expect(screen.getByText(/مرتبة حسب الأقرب إلى موقعك/)).toBeInTheDocument();
  });

  it("keeps the list as it was when the location is refused", () => {
    mockGeolocation((_ok, fail) => fail({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError));
    renderWithIntl(<NearestClubs clubs={CLUBS} />);
    fireEvent.click(screen.getByRole("button", { name: "استخدم موقعي" }));
    expect(names()).toEqual(["نادي دبي", "نادي الشارقة", "نادي أبوظبي"]);
    expect(screen.getByText(/لم يُسمح بالوصول إلى موقعك/)).toBeInTheDocument();
  });

  it.each([
    ["الإمارة", "Dubai", ["نادي دبي"]],
    ["التخصص", "Throws", ["نادي الشارقة"]],
    ["الفئة العمرية", "U16", ["نادي الشارقة", "نادي أبوظبي"]],
  ])("filters by %s", (label, value, expected) => {
    renderWithIntl(<NearestClubs clubs={CLUBS} />);
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    expect(names()).toEqual(expected);
  });

  it("says so when the filters together match no club", () => {
    renderWithIntl(<NearestClubs clubs={CLUBS} />);
    fireEvent.change(screen.getByLabelText("الإمارة"), { target: { value: "Dubai" } });
    fireEvent.change(screen.getByLabelText("التخصص"), { target: { value: "Throws" } });
    expect(screen.queryAllByRole("heading", { level: 3 })).toEqual([]);
    expect(screen.getByText(/لا توجد أندية تطابق هذا الاختيار/)).toBeInTheDocument();
  });
});
