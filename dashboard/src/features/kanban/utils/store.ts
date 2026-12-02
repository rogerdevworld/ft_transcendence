import { create } from 'zustand';
import { v4 as uuid } from 'uuid';
// import { persist } from 'zustand/middleware';

export type Priority = 'low' | 'medium' | 'high';

export type Task = {
  id: string;
  title: string;
  priority: Priority;
  description?: string;
  assignee?: string;
  dueDate?: string;
};

type KanbanState = {
  columns: Record<string, Task[]>;
  setColumns: (columns: Record<string, Task[]>) => void;
  addTask: (title: string, description?: string) => void;
};

const initialColumns: Record<string, Task[]> = {
  backlog: [
    {
      id: '1',
      title: 'Añadir recordatorios antes de los eventos',
      priority: 'high',
      description: 'Enviar avisos a asistentes y artistas antes de cada concierto aprobado.',
      dueDate: '2026-12-18'
    },
    {
      id: '2',
      title: 'Sincronizar notificaciones en tiempo real',
      priority: 'medium',
      description: 'Evaluar WebSocket o Server-Sent Events para reducir el sondeo periódico.',
      dueDate: '2027-01-15'
    },
    {
      id: '3',
      title: 'Exportar informes de analítica',
      priority: 'low',
      description: 'Permitir descargar métricas y series temporales en CSV.',
      dueDate: '2027-01-30'
    },
    {
      id: '9',
      title: 'Ampliar filtros del calendario administrativo',
      priority: 'low',
      description: 'Filtrar eventos por artista, categoría y estado de moderación.',
      dueDate: '2027-02-10'
    }
  ],
  inProgress: [
    {
      id: '4',
      title: 'Verificar migraciones y flujo de moderación',
      priority: 'high',
      description: 'Probar creación, aprobación y visibilidad de eventos y notificaciones con MariaDB.',
      dueDate: '2026-12-10'
    },
    {
      id: '5',
      title: 'Completar documentación funcional y de API',
      priority: 'high',
      description: 'Documentar roles, aprobaciones, calendario, notificaciones y endpoints.',
      dueDate: '2026-12-12'
    }
  ],
  done: [
    {
      id: '6',
      title: 'Crear perfiles públicos y categorías de creador',
      priority: 'high',
      description: 'Perfiles para cantantes, músicos, comediantes, actores y otros creadores.',
      dueDate: '2026-12-01'
    },
    {
      id: '7',
      title: 'Añadir calendario de eventos con moderación',
      priority: 'medium',
      description: 'Los eventos de artistas requieren aprobación administrativa.',
      dueDate: '2026-12-02'
    },
    {
      id: '8',
      title: 'Añadir centro de notificaciones persistente',
      priority: 'low',
      description: 'Notificar aprobaciones, mensajes y actividad relevante de soporte.',
      dueDate: '2026-12-02'
    }
  ]
};

export const useTaskStore = create<KanbanState>()(
  // To enable persistence across refreshes, uncomment the persist wrapper below:
  // persist(
  (set) => ({
    columns: initialColumns,

    setColumns: (columns) => set({ columns }),

    addTask: (title, description) =>
      set((state) => ({
        columns: {
          ...state.columns,
          backlog: [
            {
              id: uuid(),
              title,
              description,
              priority: 'medium' as Priority,
              assignee: undefined,
              dueDate: undefined
            },
            ...(state.columns.backlog ?? [])
          ]
        }
      }))
  })
  //   ,
  //   { name: 'kanban-store' }
  // )
);
