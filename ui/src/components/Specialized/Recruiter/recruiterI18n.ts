import { useEffect, useState } from "react";

export const getSelectedLanguage = () => {
  return localStorage.getItem("selectedLanguage") || "Français";
};

export const useRecruiterLanguage = () => {
  const [currentLanguage, setCurrentLanguage] = useState(getSelectedLanguage());

  useEffect(() => {
    const syncLanguage = () => {
      const storedLanguage = getSelectedLanguage();
      setCurrentLanguage((prev) => (prev === storedLanguage ? prev : storedLanguage));
    };

    const intervalId = window.setInterval(syncLanguage, 500);
    return () => window.clearInterval(intervalId);
  }, []);

  return currentLanguage;
};

export const getRecruiterLocale = (language: string) => {
  switch (language) {
    case "English":
      return "en-US";
    case "Espagnol":
      return "es-ES";
    case "Deutsch":
      return "de-DE";
    default:
      return "fr-FR";
  }
};
