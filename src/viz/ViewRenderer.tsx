import type { VizState } from '../core/types'
import { ArrayViz } from './ArrayViz'
import { TreeViz } from './TreeViz'
import { GraphViz } from './GraphViz'
import { LinkedViz } from './LinkedViz'
import { StrViz } from './StrViz'
import { PlaneViz } from './PlaneViz'
import { FsmViz } from './FsmViz'
import { MatrixViz, SqViz } from './SimpleViews'
import { GanttViz } from './GanttViz'
import { SeekViz } from './SeekViz'

export function ViewRenderer({ state }: { state: VizState }) {
  switch (state.kind) {
    case 'array':
      return <ArrayViz s={state} />
    case 'tree':
      return <TreeViz s={state} />
    case 'graph':
      return <GraphViz s={state} />
    case 'linked':
      return <LinkedViz s={state} />
    case 'matrix':
      return <MatrixViz s={state} />
    case 'sq':
      return <SqViz s={state} />
    case 'str':
      return <StrViz s={state} />
    case 'plane':
      return <PlaneViz s={state} />
    case 'fsm':
      return <FsmViz s={state} />
    case 'gantt':
      return <GanttViz s={state} />
    case 'seek':
      return <SeekViz s={state} />
    default:
      return <div className="empty">该视图即将支持</div>
  }
}
