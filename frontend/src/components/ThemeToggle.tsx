"use client";

import { Moon, Sun } from "lucide-react";
import { toggleTheme } from "@/lib/theme";

export function ThemeToggle() {
    return (
        <button type="button" onClick={toggleTheme} aria-label="Switch between light and dark theme" title="Switch between light and dark theme" className="btn-icon">
            <Sun size={20} aria-hidden="true" className="light:hidden" />
            <Moon size={20} aria-hidden="true" className="hidden light:block" />
        </button>
    );
}
