// RESTORING: how much a cleaned-up item gains. The server uses this, so the phone can't invent a value.
export type Grade = "fair" | "fine" | "mint";
export const GRADES: Record<Grade, { label: string; min: number; mult: number }> = {
  mint: { label: "Mint condition!", min: 0.96, mult: 1.3 },
  fine: { label: "Fine condition", min: 0.8, mult: 1.18 },
  fair: { label: "Fair condition", min: 0, mult: 1.08 },
};
export const gradeFor = (clean: number): Grade => (clean >= GRADES.mint.min ? "mint" : clean >= GRADES.fine.min ? "fine" : "fair");
export const pctUp = (g: Grade) => Math.round((GRADES[g].mult - 1) * 100);
