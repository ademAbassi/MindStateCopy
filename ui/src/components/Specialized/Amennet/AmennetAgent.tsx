import { useState } from "react";
import { LoginScreen } from "./components/LoginScreen";
import { BankApp } from "./components/BankApp";
import "./styles/chat.css";

/**
 * Amennet (Version Beta)
 * ----------------------
 * Native port of the Amen Bank AI assistant inside the MindState platform.
 *
 * Backend  : served by the platform's AI service under /ai/api/amennet/*
 *            (registered in app/ai/src/main.py, whitelisted in introspection
 *            middleware because it uses its own demo JWT).
 * Frontend : direct React composition — LoginScreen → BankApp + ChatWidget.
 *
 * Demo credentials  : CLT-AMEN-001 / any password
 * Demo OTP         : 123456
 */
export default function AmennetAgent() {
  const [token, setToken] = useState<string | null>(null);
  const [userName, setUserName] = useState("");

  return (
    <div className="amennet-app">
      {!token ? (
        <LoginScreen
          onAuth={(t, u) => {
            setToken(t);
            setUserName(u);
          }}
        />
      ) : (
        <BankApp
          token={token}
          userName={userName}
          onLogout={() => {
            setToken(null);
            setUserName("");
          }}
        />
      )}
    </div>
  );
}
