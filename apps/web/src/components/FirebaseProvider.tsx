"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "@/lib/firebase";

interface FirebaseContextValue {
  user: User | null;
  loading: boolean;
  authError: string | null;
  needsExternalBrowser: boolean;
  signInWithGoogle: () => Promise<User | null>;
  logout: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  loading: true,
  authError: null,
  needsExternalBrowser: false,
  signInWithGoogle: async () => null,
  logout: async () => {},
});

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsExternalBrowser, setNeedsExternalBrowser] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthError(null);
    setNeedsExternalBrowser(false);

    if (typeof window !== "undefined") {
      const standaloneUrl = new URL(window.location.href);
      if (standaloneUrl.hostname === "127.0.0.1") {
        standaloneUrl.hostname = "localhost";
        window.location.replace(standaloneUrl.toString());
        return null;
      }
      if (window.self !== window.top) {
        setNeedsExternalBrowser(true);
      }
    }

    try {
      const result = await signInWithPopup(auth, new GoogleAuthProvider());
      const signedInUser = result.user;

      // Ensure non-PII cricketer profile exists in /users/{uid}
      const userRef = doc(db, "users", signedInUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: signedInUser.uid,
            displayName: (signedInUser.displayName ?? "Cricketer").slice(0, 100),
            photoURL: (signedInUser.photoURL ?? "").slice(0, 2048),
            city: "",
            createdAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${signedInUser.uid}`);
      }

      return signedInUser;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request" ||
        code === "auth/unauthorized-domain"
      ) {
        setNeedsExternalBrowser(true);
      }
      setAuthError(err instanceof Error ? err.message : "Sign-in failed");
      return null;
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        loading,
        authError,
        needsExternalBrowser,
        signInWithGoogle,
        logout,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  return useContext(FirebaseContext);
}
