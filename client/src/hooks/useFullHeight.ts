import { useMatches } from '@tanstack/react-router'

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /**
     * A full-height page (the editors): no footer and no agency band; the page fills the viewport
     * under the top bar. Set with `staticData: { fullHeight: true }` on the route.
     */
    fullHeight?: boolean
  }
}

/** Is the current page a full-height one (see StaticDataRouteOption.fullHeight)? */
export const useFullHeight = () => useMatches({ select: (matches) => matches.some((m) => m.staticData?.fullHeight === true) })
