import type { Ctx } from '../App'
import { Nav } from '../components/ui'

export function GafferScreen({ go }: Ctx) {
  return <><main className="flex-1 p-5 text-soft">Coming soon</main><Nav current="next" go={go} /></>
}
