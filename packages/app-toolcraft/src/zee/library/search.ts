import * as React from 'react'
import { filterLibraryTree, type LibraryFolder } from './tree'

/** The query and the filtered tree it produces. */
export function useLibrarySearch(root: LibraryFolder | null): { query: string; setQuery(q: string): void; filtered: LibraryFolder | null } {
  const [query, setQuery] = React.useState('')
  const filtered = React.useMemo(() => (root ? filterLibraryTree(root, query) : null), [root, query])
  return { query, setQuery, filtered }
}
