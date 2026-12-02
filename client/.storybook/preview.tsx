import type { Preview, Decorator } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { ThemeProvider } from "../src/components/theme-provider";
import { TooltipProvider } from "../src/components/ui/tooltip";
import type { ResolvedTheme } from "../src/lib/theme";
import "../src/index.css";

// ---- Theme: the toolbar toggle forces light/dark through the app's ThemeProvider ----
// (it puts `.dark` on <html>, exactly as the app does, and feeds `useTheme()`).
const withTheme: Decorator = (Story, ctx) => (
  <ThemeProvider theme={(ctx.globals.theme as ResolvedTheme) ?? "light"}>
    <TooltipProvider>
      <div className="bg-background text-foreground min-h-full p-4">
        <Story />
      </div>
    </TooltipProvider>
  </ThemeProvider>
);

// ---- React Query: fresh client per story, no retries, so hooks don't hang ----
const withQueryClient: Decorator = (Story) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  return (
    <QueryClientProvider client={client}>
      <Story />
    </QueryClientProvider>
  );
};

// ---- Router: components using <Link> / useNavigate need a live router ------
// Memory history, single root route that renders the story. Set
// `parameters.router.initialEntries` to start at a different path.
const withRouter: Decorator = (Story, ctx) => {
  const initialEntries = (ctx.parameters.router?.initialEntries as string[]) ?? ["/"];
  const rootRoute = createRootRoute({ component: () => <Story /> });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries }),
  });
  return <RouterProvider router={router} />;
};

const preview: Preview = {
  decorators: [withRouter, withQueryClient, withTheme],
  globalTypes: {
    theme: {
      description: "Color scheme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark", title: "Dark", icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light" },
  parameters: {
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    a11y: { test: "error" },
    layout: "padded",
  },
};

export default preview;
