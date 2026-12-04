// Demo guest sign-in (plan.md D31): this browser's demo learner id, sent with every API request.

const ID_KEY = 'demoLearnerId'
const NAME_KEY = 'demoLastName'

const read = (k: string) => {
  try {
    return localStorage.getItem(k) ?? ''
  } catch {
    return ''
  }
}

export const demoLearner = {
  id: () => read(ID_KEY),
  lastName: () => read(NAME_KEY),
  set(id: string, name: string) {
    try {
      localStorage.setItem(ID_KEY, id)
      localStorage.setItem(NAME_KEY, name)
    } catch {
      /* private browsing: the sign-in lasts for this page only */
    }
  },
  /** Sign out of the demo learner (the name is kept to prefill the next sign-in). */
  clear() {
    try {
      localStorage.removeItem(ID_KEY)
    } catch {
      /* ignore */
    }
  },
}
