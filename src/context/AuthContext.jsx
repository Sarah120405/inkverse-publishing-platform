import { createContext, useContext, useState, useEffect } from "react";
import { deleteAuthToken, saveAuthToken } from "../utils/indexedDB";

const AuthContext = createContext();

function AuthProvider({ children }) {
  const [authData, setauthData] = useState({
    user: null,
    token: null,
  });

  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const restoreAuth = async () => {
      try {
        const user = JSON.parse(localStorage.getItem("user"));
        const token = localStorage.getItem("token");

        if (user && token) {
          setauthData({ user, token });

          await saveAuthToken(token, user.id);
        } else {
          await deleteAuthToken();
        }
      } catch (error) {
        console.error("Authentication restoration failed:", error);

        localStorage.removeItem("user");
        localStorage.removeItem("token");

        try {
          await deleteAuthToken();
        } catch (storageError) {
          console.error(
            "Failed to clear stored authentication: ",
            storageError,
          );
        }
      } finally {
        setAuthLoading(false);
      }
    };

    restoreAuth();
  }, []);
  async function handleLogin(user, token) {
    setauthData({ user, token });
    localStorage.setItem("user", JSON.stringify(user));
    localStorage.setItem("token", token);

    try {
      await saveAuthToken(token, user.id);
    } catch (error) {
      console.error("Failed to store authentication token: ", error);
    }
  }
  async function handleLogout() {
    setauthData({ user: null, token: null });
    localStorage.removeItem("user");
    localStorage.removeItem("token");

    try {
      await deleteAuthToken();
    } catch (error) {
      console.error("Failed to remove authentication token:", error);
    }
  }
  return (
    <AuthContext.Provider
      value={{ authData, handleLogin, handleLogout, authLoading }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function useAuth() {
  return useContext(AuthContext);
}

export { AuthProvider, useAuth };
