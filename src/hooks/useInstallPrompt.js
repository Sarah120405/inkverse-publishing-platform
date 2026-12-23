import { useState, useEffect } from "react";
function useInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isInstallPromptSupported, setIsInstallPromptSupported] =
    useState(false);
  useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      console.log("Before install event fired");

      setIsInstallPromptSupported(true);
      setDeferredPrompt(event);
    };

    const handleAppInstalled = () => {
      console.log("Inkverse successfully installed");

      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const installApp = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();

    const { outcome } = await deferredPrompt.userChoice;

    console.log("Installation outcome:", outcome);

    setDeferredPrompt(null);
  };

  return { deferredPrompt, installApp, isInstalled, isInstallPromptSupported };
}

function useStandaloneMode() {
  const [isStandalone, setIsStandalone] = useState(
    window.matchMedia("(display-mode: standalone)").matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia("(display-mode: standalone)");

    const handleChange = (event) => {
      setIsStandalone(event.matches);
    };

    mediaQuery.addEventListener("change", handleChange);

    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  return isStandalone;
}

export { useInstallPrompt, useStandaloneMode };
