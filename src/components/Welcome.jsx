import { useInstallPrompt, useStandaloneMode } from "../hooks/useInstallPrompt";

function Welcome() {
  const { deferredPrompt, installApp, isInstalled, isInstallPromptSupported } =
    useInstallPrompt();
  const isStandalone = useStandaloneMode();
  const userAgent = navigator.userAgent;

  const isIOS = /iPad|iPhone|iPod/.test(userAgent);

  const isAndroid = /Android/.test(userAgent);

  const isSafari =
    /Safari/i.test(userAgent) &&
    !/(Chrome|Chromium|CriOS|FxiOS|Edg|OPR)/i.test(userAgent);
  const isFirefox = /Firefox|FxiOS/i.test(navigator.userAgent);
  console.log("STANDALONE MODE: ", isStandalone);

  return (
    <>
      <div
        className="relative min-h-[calc(100vh-73px)] flex flex-col justify-center px-16 bg-center bg-bg-primary"
        style={{ backgroundImage: "url('/src/assets/welcome-bg.jpg')" }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-bg-primary/90 to transparent"></div>
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-6">
            <span className="w-10 h-px bg-gold block"></span>
            <span className="text-xs tracking=[0.2rem] uppercase text-gold font-lora">
              The Publishing Platform
            </span>
          </div>

          <h1 className="text-6xl font-bold leading-[1.1] mb-4 font-playfair">
            Where Stories
            <em className="text-gold italic"> Find Their Voice</em>
          </h1>
          <p className="max-w-[600px] leading-relaxed mb-6 text-gold-light">
            Discover a world of literary wonders at your fingertips. Our
            platform connects authors and readers, offering a seamless
            experience for publishing and exploring captivating stories. Whether
            you're an aspiring writer or an avid reader, join us on this journey
            of creativity and imagination.
          </p>

          <div className="flex flex-col mt-2">
            <div className="flex flex-wrap items-center gap-4 ">
              <button className="bg-gold text-white px-8 py-3 border-none text-base transiting-all hover:-translate-y-0.5 hover:bg-gold-light hover:shadow-[0_4px_15px_rgba(201,168,76,0.3)]">
                Publish Now
              </button>
              <button className="bg-transparent border border-cream text-cream px-8 py-3 text-base transition-all hover:-translate-y-0.5 hover:bg-cream hover:text-bg-primary hover:shadow-[0_4px_15px_rgba(201,168,76,0.3)]">
                Browse Library
              </button>
              {deferredPrompt && !isInstalled && (
                <button
                  onClick={installApp}
                  className="border border-gold text-gold px-8 py-3 text-base transition-all hover:bg-gold hover:text-bg-primary"
                >
                  Install Inkverse
                </button>
              )}
            </div>
            {!isStandalone && !isInstalled && !isInstallPromptSupported && (
              <div
                className="mt-6 max-w-md rounded-lg border border-gold/30
                    bg-bg-secondary/90 p-4 shadow-lg"
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-gold text-lg">↓</span>
                  <h3 className="text-cream font-playfair text-lg">
                    Install Inkverse
                  </h3>
                </div>

                <p className="text-cream-dim text-sm leading-relaxed">
                  {isFirefox
                    ? "Firefox does not offer the same desktop PWA installation experience. Bookmark Inkverse for quick access."
                    : isIOS && isSafari
                      ? "Tap Share in Safari, then select Add to Home Screen."
                      : isAndroid
                        ? "Open your browser menu and select Install app or Add to Home screen."
                        : "Open your browser menu and select Install Inkverse or Install this site as an app."}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export { Welcome };
