/** Demo accounts (client-side mock auth). All of them share one demo password. */
export type Role = "INSPECTOR" | "WATER" | "MANAGER" | "OPERATOR";

export interface Account {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export const DEMO_LOGIN = "admin123";
export const DEMO_PASSWORD = "admin123";

export const ACCOUNTS: Account[] = [
  { id: "u1", email: "inspector@agro-land.demo", name: "Sardor Aliyev", role: "INSPECTOR" },
  { id: "u2", email: "water@agro-land.demo", name: "Malika Yusupova", role: "WATER" },
  { id: "u3", email: "manager@agro-land.demo", name: "Bekzod Tursunov", role: "MANAGER" },
  { id: "u4", email: "operator@agro-land.demo", name: "Jasur Nazarov", role: "OPERATOR" },
];

/** The drone operator flies; confirming or rejecting a sign is a specialist's decision. */
export const canDecide = (r: Role) => r !== "OPERATOR";
