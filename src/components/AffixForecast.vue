<template>
  <details class="forecast">
    <summary>
      <span>本次{{ local ? '子目标' : character ? '角色' : '' }}达标 <b>{{ percent(data.done) }}</b></span>
      <span v-if="data.forced">抽中目标词条 <b>{{ percent(data.hit) }}</b></span>
      <span v-else>改善 <b>{{ percent(data.improved) }}</b></span>
      <span class="link">查看分布</span>
    </summary>
    <div class="forecast-body">
      <p class="best" v-if="data.best">
        最大改善 · 后续少用约 {{ stones(data.baseline - data.best.remaining) }} 石
        <br>{{ data.best.label }}（{{ percent(data.best.probability) }}）
        <template v-if="data.bestProbability > data.best.probability + 1e-10">
          等并列结果，共 {{ percent(data.bestProbability) }}
        </template>
      </p>
      <p class="hint">
        <template v-if="data.gate != null">秘钥门槛按全石头期望判断，本次变优概率为 {{ percent(data.gate) }}。</template>
        {{ local ? '只看本件子目标。' : '' }}{{ data.forced ? '首洗固定 11 阶，必须应用。抽中任一目标词条即计入命中。' : '以保留原词条、结算本次锁后的期望为基准。' }}
        改善指剩余石头期望降低，含达标，不扣本次费用。
        {{ adaptive ? '只列本件目标词条，剩余期望按四件合算。' : '按栏位顺序显示。区间是合并统计，其他 10% / 12% 表示非目标词条的抽取权重。' }}
      </p>
      <div class="controls">
        <button type="button" :aria-pressed="!byGain" @click="choose(false)">概率优先</button>
        <button type="button" :aria-pressed="byGain" @click="choose(true)">改善优先</button>
        <span>共 {{ data.rows.length }} 种</span>
      </div>
      <div v-for="(row, i) in visible" :key="i" class="outcome">
        <div class="state"><strong>{{ row.label }}</strong><b>{{ percent(row.probability) }}</b></div>
        <div class="advice">
          <span :class="{ accept: row.apply }">{{ row.apply ? row.remaining === 0 ? '应用 · 达标' : row.savesKeys ? '应用 · 省秘钥' : '应用' : '保留原词条' }}</span>
          <span>若应用，还需 {{ stones(row.remaining) }} 石</span>
        </div>
        <div class="track"><div :style="{ width: (row.probability * 100) + '%' }"></div></div>
      </div>
      <div v-if="pages > 1" class="pager">
        <button type="button" :disabled="page === 1" @click="page--">上一页</button>
        <span>{{ page }} / {{ pages }}</span>
        <button type="button" :disabled="page === pages" @click="page++">下一页</button>
      </div>
    </div>
  </details>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  data: { type: Object, required: true },
  local: Boolean,
  adaptive: Boolean,
  character: Boolean,
})
const byGain = ref(false)
const page = ref(1)
const pageSize = 6
const pages = computed(() => Math.ceil(props.data.rows.length / pageSize))
const ordered = computed(() => byGain.value
  ? [...props.data.rows].sort((a, b) => a.remaining - b.remaining)
  : props.data.rows)
const visible = computed(() => ordered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
function choose(value) {
  byGain.value = value
  page.value = 1
}
watch(() => props.data, () => choose(false))

function percent(p) {
  if (p <= 0) return '0%'
  if (p >= 1 - 1e-12) return '100%'
  if (p >= .99995) return '>99.99%'
  return Number((p * 100).toPrecision(4)) + '%'
}
function stones(n) {
  return n > 0 && n < .01 ? '<0.01' : Number(n.toFixed(2))
}
</script>

<style scoped>
.forecast { margin-top: 8px; color: #324666; font-size: 13px; line-height: 1.6; font-variant-numeric: tabular-nums; }
summary { cursor: pointer; color: #385880; padding: 6px 0; }
summary span { display: inline-block; margin-right: 10px; }
summary b, .link { color: #2857be; }
.forecast-body { padding: 10px 12px; border-radius: 8px; border: 1px solid #dae6f8; background: #fff; }
.best, .hint { margin: 0 0 10px; }
.best { color: #3553ff; font-weight: 600; }
.hint, .advice { color: #65758c; font-size: 12px; }
.state, .advice, .controls, .pager { display: flex; gap: 6px; justify-content: space-between; align-items: center; flex-wrap: wrap; }
.controls { justify-content: flex-start; }
.controls span { margin-left: auto; }
.outcome { margin-top: 12px; }
.state strong { overflow-wrap: anywhere; font-weight: 500; }
.accept { color: #3553ff; font-weight: 600; }
.track { height: 3px; margin-top: 4px; background: #edf3fd; }
.track div { height: 100%; background: #1fa2ff; }
button { padding: 6px 9px; border-radius: 6px; background: #eef4fd; color: #2452a7; border: 0; min-height: 32px; cursor: pointer; }
button[aria-pressed=true] { color: white; background: #315ec6; }
button:disabled { opacity: .45; cursor: default; }
.pager { margin-top: 12px; }
</style>
