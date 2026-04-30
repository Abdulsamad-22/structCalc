// Store for project management

// Manages:
//   - List of all projects
//   - Currently active project
//   - Project CRUD operations

import type { Project } from "../types";
import { create } from "zustand";
import { persist } from "zustand/middleware";

// SECTION 1 — STATE AND ACTIONS

interface ProjectState {
  projects: Project[];
  activeProjectId: string | null;
}

interface ProjectActions {
  // Create a new project and set it as active
  createProject: (name: string, engineer?: string) => Project;

  // Set the active project
  setActiveProject: (id: string) => void;

  // Update project metadata
  updateProject: (id: string, updates: Partial<Project>) => void;

  // Delete a project
  deleteProject: (id: string) => void;

  // Get the currently active project
  getActiveProject: () => Project | null;
}

// SECTION 2 — STORE

export const useProjectStore = create<ProjectState & ProjectActions>()(
  persist(
    (set, get) => ({
      projects: [],
      activeProjectId: null,

      createProject: (name, engineer) => {
        const project: Project = {
          id: crypto.randomUUID(),
          name,
          engineer,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          code: "BS8110",
        };

        set((state) => ({
          projects: [...state.projects, project],
          activeProjectId: project.id,
        }));

        return project;
      },

      setActiveProject: (id) => {
        set({ activeProjectId: id });
      },

      updateProject: (id, updates) => {
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p,
          ),
        }));
      },

      deleteProject: (id) => {
        set((state) => ({
          projects: state.projects.filter((p) => p.id !== id),
          activeProjectId:
            state.activeProjectId === id ? null : state.activeProjectId,
        }));
      },

      getActiveProject: () => {
        const { projects, activeProjectId } = get();
        return projects.find((p) => p.id === activeProjectId) ?? null;
      },
    }),
    {
      name: "structcalc-projects",
    },
  ),
);
