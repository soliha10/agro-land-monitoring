import { Globe, LogIn } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Badge, Button } from "@/components/ui";
import { ACCOUNTS } from "@/data/accounts";
import { useT, type TKey } from "@/i18n";
import { useApp } from "@/store/app";

export function Login() {
  const t = useT();
  const login = useApp((s) => s.login);
  const [email, setEmail] = useState(ACCOUNTS[0].email);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);

  return (
    <div className="relative flex min-h-full items-center justify-center overflow-hidden p-6">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,168,97,0.18),transparent_60%)]" />
      <div className="relative w-full max-w-md rounded-2xl border border-border-strong bg-surface/90 p-7 shadow-2xl">
        <div className="mb-6 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <img src="/favicon.svg" alt="" className="size-10" />
            <div>
              <div className="text-lg font-bold tracking-wide">AGRO & LAND MONITORING</div>
              <div className="text-xs text-muted">{t("app.tagline")}</div>
            </div>
          </div>
          <LanguageSwitcher />
        </div>
        <h1 className="text-xl font-semibold">{t("login.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("login.subtitle")}</p>
        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(!login(username, email, password));
          }}
        >
          <label className="block">
            <span className="text-xs text-muted">{t("login.account")}</span>
            <select value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-md border border-border-strong bg-surface-2 px-3 text-sm">
              {ACCOUNTS.map((a) => (
                <option key={a.id} value={a.email}>
                  {a.name} · {t(`role.${a.role}` as TKey)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-muted">{t("login.username")}</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1 h-10 w-full rounded-md border border-border-strong bg-surface-2 px-3 text-sm"
              autoComplete="username"
            />
          </label>
          <label className="block">
            <span className="text-xs text-muted">{t("login.password")}</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-10 w-full rounded-md border border-border-strong bg-surface-2 px-3 text-sm"
              autoComplete="current-password"
            />
          </label>
          {error && <p className="text-sm text-red-300">{t("login.error")}</p>}
          <Button variant="primary" className="h-10 w-full" type="submit">
            <LogIn className="size-4" />
            {t("login.submit")}
          </Button>
        </form>
        <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
          <Badge tone="warning">{t("app.demoData")}</Badge>
          <Link to="/portal" className="flex items-center gap-1.5 text-sm text-green-300 hover:underline">
            <Globe className="size-4" />
            {t("login.portal")}
          </Link>
        </div>
      </div>
    </div>
  );
}
