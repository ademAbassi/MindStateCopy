import React, { createContext, useContext } from "react";
import { useDesignMode, DesignMode } from "./useDesignMode";

interface DesignModeContextValue {
    designMode: DesignMode;
    toggleDesignMode: () => void;
    setDesignMode: (mode: DesignMode) => void;
    isNewDesign: boolean;
}

const DesignModeContext = createContext<DesignModeContextValue>({
    designMode: "legacy",
    toggleDesignMode: () => {},
    setDesignMode: () => {},
    isNewDesign: false,
});

export const DesignModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { designMode, toggleDesignMode, setDesignMode } = useDesignMode();
    const isNewDesign = designMode === "new";

    return (
        <DesignModeContext.Provider value={{ designMode, toggleDesignMode, setDesignMode, isNewDesign }}>
            {children}
        </DesignModeContext.Provider>
    );
};

export const useDesignModeContext = () => useContext(DesignModeContext);
