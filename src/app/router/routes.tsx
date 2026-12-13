import { type RouteObject } from "react-router";
import { AppShell } from "@/app/layouts/AppShell";
import { NotFoundPage } from "@/app/router/NotFoundPage";
import { AdminDashboardPage } from "@/modules/admin/pages/AdminDashboardPage";
import { RequireAuth } from "@/modules/auth/components/RequireAuth";
import { RequireRole } from "@/modules/auth/components/RequireRole";
import { ForgotPasswordPage } from "@/modules/auth/pages/ForgotPasswordPage";
import { LoginPage } from "@/modules/auth/pages/LoginPage";
import { RegisterPage } from "@/modules/auth/pages/RegisterPage";
import { ResetPasswordPage } from "@/modules/auth/pages/ResetPasswordPage";
import { ConceptDetailPage } from "@/modules/knowledge/pages/ConceptDetailPage";
import { DomainDetailPage } from "@/modules/knowledge/pages/DomainDetailPage";
import { ExplorePage } from "@/modules/knowledge/pages/ExplorePage";
import { HomeOverviewPage } from "@/modules/knowledge/pages/HomeOverviewPage";
import { LearningBookmarksPage } from "@/modules/learning/pages/LearningBookmarksPage";
import { LearningDashboardPage } from "@/modules/learning/pages/LearningDashboardPage";
import { LearningGoalsPage } from "@/modules/learning/pages/LearningGoalsPage";
import { LearningNotesPage } from "@/modules/learning/pages/LearningNotesPage";
import { LearningPlanDetailPage } from "@/modules/learning/pages/LearningPlanDetailPage";
import { LearningPlansPage } from "@/modules/learning/pages/LearningPlansPage";
import { StudySessionsPage } from "@/modules/learning/pages/StudySessionsPage";
import { OfflineLibraryPage } from "@/modules/offline/pages/OfflineLibraryPage";
import { ResourceDetailPage } from "@/modules/resources/pages/ResourceDetailPage";
import { ResourcesPage } from "@/modules/resources/pages/ResourcesPage";
import { SearchPage } from "@/modules/search/pages/SearchPage";
import { ExternalToolDetailPage } from "@/modules/toolkit/pages/ExternalToolDetailPage";
import { ToolkitPage } from "@/modules/toolkit/pages/ToolkitPage";
import { UtilityDetailPage } from "@/modules/toolkit/pages/UtilityDetailPage";
import { ROUTES } from "@/shared/constants/navigation";

export const appRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      {
        path: ROUTES.HOME,
        element: <HomeOverviewPage />,
      },
      {
        path: ROUTES.EXPLORE,
        element: <ExplorePage />,
      },
      {
        path: ROUTES.DOMAIN_PATTERN,
        element: <DomainDetailPage />,
      },
      {
        path: ROUTES.CONCEPT_PATTERN,
        element: <ConceptDetailPage />,
      },
      {
        path: ROUTES.SEARCH,
        element: <SearchPage />,
      },
      {
        path: ROUTES.RESOURCES,
        element: <ResourcesPage />,
      },
      {
        path: ROUTES.RESOURCE_PATTERN,
        element: <ResourceDetailPage />,
      },
      {
        path: ROUTES.TOOLS,
        element: <ToolkitPage />,
      },
      {
        path: ROUTES.TOOL_UTILITY_PATTERN,
        element: <UtilityDetailPage />,
      },
      {
        path: ROUTES.TOOL_DIRECTORY_PATTERN,
        element: <ExternalToolDetailPage />,
      },
      {
        path: ROUTES.LEARNING,
        element: (
          <RequireAuth>
            <LearningDashboardPage />
          </RequireAuth>
        ),
      },
      {
        path: ROUTES.LEARNING_PLANS,
        element: (
          <RequireAuth>
            <LearningPlansPage />
          </RequireAuth>
        ),
      },
      {
        path: ROUTES.LEARNING_PLAN_PATTERN,
        element: (
          <RequireAuth>
            <LearningPlanDetailPage />
          </RequireAuth>
        ),
      },
      {
        path: ROUTES.LEARNING_SESSIONS,
        element: (
          <RequireAuth>
            <StudySessionsPage />
          </RequireAuth>
        ),
      },
      {
        path: ROUTES.LEARNING_GOALS,
        element: (
          <RequireAuth>
            <LearningGoalsPage />
          </RequireAuth>
        ),
      },
      {
        path: ROUTES.LEARNING_NOTES,
        element: (
          <RequireAuth>
            <LearningNotesPage />
          </RequireAuth>
        ),
      },
      {
        path: ROUTES.LEARNING_BOOKMARKS,
        element: (
          <RequireAuth>
            <LearningBookmarksPage />
          </RequireAuth>
        ),
      },
      {
        path: ROUTES.LOGIN,
        element: <LoginPage />,
      },
      {
        path: ROUTES.REGISTER,
        element: <RegisterPage />,
      },
      {
        path: ROUTES.FORGOT_PASSWORD,
        element: <ForgotPasswordPage />,
      },
      {
        path: ROUTES.RESET_PASSWORD,
        element: <ResetPasswordPage />,
      },
      {
        path: ROUTES.OFFLINE,
        element: <OfflineLibraryPage />,
      },
      {
        path: ROUTES.ADMIN,
        element: (
          <RequireRole requiredRole="administrator">
            <AdminDashboardPage />
          </RequireRole>
        ),
      },
      {
        path: "*",
        element: <NotFoundPage />,
      },
    ],
  },
];
