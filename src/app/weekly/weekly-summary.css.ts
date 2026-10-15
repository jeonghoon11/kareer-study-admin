import { style } from "@vanilla-extract/css";

export const fineSummary = style({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 20,
  marginBottom: 16,
  padding: "16px 20px",
  border: "1px solid #dbe4ff",
  borderRadius: 18,
  background: "linear-gradient(115deg, #ffffff 0%, #f4f7ff 100%)",
  boxShadow: "0 8px 24px rgb(49 100 255 / 6%)",
  "@media": {
    "screen and (max-width: 639px)": {
      alignItems: "flex-start",
      gap: 12,
      padding: "14px 16px",
    },
  },
});

export const fineSummaryContent = style({
  minWidth: 0,
});

export const fineSummaryTitle = style({
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 8,
});

export const fineSummaryHeading = style({
  margin: 0,
  color: "#1f2937",
  fontSize: 16,
  fontWeight: 750,
  letterSpacing: "-0.02em",
});

export const fineSummaryDescription = style({
  margin: "5px 0 0",
  color: "#5b6470",
  fontSize: 13,
  lineHeight: 1.45,
});

export const successTargetControl = style({
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 8,
  marginTop: 10,
  color: "#364152",
  fontSize: 13,
  fontWeight: 650,
});

export const successTargetSelect = style({
  minHeight: 40,
  padding: "0 28px 0 10px",
  border: "1px solid #cbd5e1",
  borderRadius: 10,
  background: "#fff",
  color: "#1f2937",
  font: "inherit",
  cursor: "pointer",
  selectors: {
    "&:focus-visible": {
      outline: "3px solid rgb(49 100 255 / 28%)",
      outlineOffset: 2,
      borderColor: "#3164ff",
    },
    "&:disabled": {
      cursor: "wait",
      opacity: 0.7,
    },
  },
});

export const successTargetError = style({
  color: "#9f2525",
  fontWeight: 500,
});

export const fineSummaryAmount = style({
  flex: "0 0 auto",
  color: "#1f2937",
  fontSize: 26,
  fontWeight: 800,
  letterSpacing: "-0.04em",
  whiteSpace: "nowrap",
  "@media": {
    "screen and (max-width: 639px)": {
      fontSize: 21,
    },
  },
});

export const memberSummary = style({
  display: "grid",
  justifyItems: "start",
  gap: 4,
  color: "#364152",
  fontSize: 13,
  lineHeight: 1.4,
});

export const memberFine = style({
  color: "#1f2937",
  fontWeight: 750,
  fontVariantNumeric: "tabular-nums",
});
