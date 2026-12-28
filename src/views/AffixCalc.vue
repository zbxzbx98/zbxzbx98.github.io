<template>
  <div class="vanta-bg" ref="vantaRef"></div>
  <div class="content-wrapper">
    <h1>胜利女神装备洗练计算器</h1>

    <div class="rule-switch-row">
      <span class="rule-switch-label">洗练规则：</span>
      <el-radio-group v-model="ruleVersion" size="small">
        <el-radio-button value="cn">国服版</el-radio-button>
        <el-radio-button value="global">国际服版</el-radio-button>
        <el-radio-button value="legacy">旧版</el-radio-button>
      </el-radio-group>
      <template v-if="ruleVersion === 'global'">
        <span class="rule-switch-label">每日拦截次数：</span>
        <el-select v-model="intDailyRuns" size="small" style="width: 88px">
          <el-option v-for="n in INT_DAILY_RUN_OPTIONS" :key="n" :label="n + ' 次'" :value="n" />
        </el-select>
      </template>
      <span class="rule-switch-hint" :class="{ 'is-deprecated': ruleVersion === 'legacy' }">{{ ruleVersionHint }}</span>
    </div>

    <div style="text-align: center; margin-bottom: 20px;">
      <el-button color="#1fa2ff" plain @click="$router.push('Home')">返回主页</el-button>
      <a href="https://www.bilibili.com/toy/AffixCalc/index.html" style="margin-left: 10px; margin-right: 10px;"><el-button color="#1fa2ff" plain>查看B站版</el-button></a>
      <el-button color="#1fa2ff" plain @click="$router.push('NikkeCalc')">资源产出计算器</el-button>
    </div>

    <div class="container">
      <el-tabs v-model="activeTab" type="border-card" class="main-tabs">
        <!-- ==================== 单装备词条计算 ==================== -->
        <el-tab-pane label="单装备词条计算" name="single">
          <div class="panel save-panel">
            <h3 class="panel-title">存档/读取</h3>
            <div class="save-row">
              <el-button color="#1fa2ff" @click="openAkaDialog">读取阿卡数据</el-button>
              <el-button plain class="case-import" :disabled="computing || compareLoading" title="从剪贴板导入排查码" @click="importCase" @paste.prevent="importCase">导入排查码</el-button>
              <!-- <el-button plain :disabled="!akaSaveEnabled" :loading="akaSaving" @click="confirmSaveToAka">保存到阿卡</el-button> -->
            </div>
            <p class="note">「读取阿卡数据」从阿卡拉取角色装备并加载到当前装备</p><!-- ；「保存到阿卡」将当前装备写回阿卡（需先读取角色，目标词条不参与）。 -->
            <p v-if="akaLoadedLabel" class="note" style="color:#1fa2ff; font-weight:bold;">当前读取：{{ akaLoadedLabel }}</p>
          </div>

          <div class="panel">
            <h2 class="panel-title">① 当前装备状态</h2>
            <p class="panel-note">按栏位选择已有词条与阶数；一号栏位选择「空词条」时视为全新装备，其余栏位自动置空且不可更改。每件装备最多锁定 2 个栏位。</p>
            <div class="slot-list">
              <div class="slot-row" v-for="(slot, i) in singleGear.slots" :key="i">
                <span class="slot-label">栏位{{ i + 1 }}</span>
                <el-select
                  v-model="slot.effect"
                  style="width: 190px"
                  :disabled="i > 0 && singleGear.slots[0].effect === 'wd'"
                  @change="onSlotEffectChange(singleGear, i)"
                >
                  <el-option v-for="e in effectOptions" :key="e.code" :label="e.name" :value="e.code" />
                </el-select>
                <el-select
                  v-model="slot.tier"
                  style="width: 170px"
                  :disabled="slot.effect === 'wd' || (i > 0 && singleGear.slots[0].effect === 'wd')"
                  placeholder="选择阶数"
                >
                  <el-option v-for="t in tierOptions(slot.effect)" :key="t.value" :label="t.label" :value="t.value" />
                </el-select>
                <el-checkbox v-model="slot.locked" :disabled="lockDisabled(singleGear, i)">已锁定</el-checkbox>
              </div>
            </div>
          </div>

          <div class="panel">
            <h2 class="panel-title">② 目标词条（最多 3 个，不可重复）</h2>
            <p class="panel-note">同一行下拉可多选词条并合并为同一目标：抽中其中任意一个（达到期望阶数）即算该目标达标，等价于把它们的概率权重合并（如 暴击伤害+暴击率 11 阶 = bsbj11）。不同行的目标仍需同时满足；所有词条全局不可重复。</p>
            <div class="slot-list">
              <div class="slot-row" v-for="(t, i) in singleTargets" :key="i">
                <span class="slot-label">目标{{ i + 1 }}</span>
                <el-select v-model="t.effects" multiple style="width: 220px" placeholder="选择词条（可多选）">
                  <el-option v-for="e in availableEffects(singleTargets, i)" :key="e.code" :label="e.name" :value="e.code" />
                </el-select>
                <el-select v-model="t.tier" style="width: 170px" :disabled="!t.effects || !t.effects.length" placeholder="选择阶数">
                  <el-option v-for="tier in tierOptions(t.effects)" :key="tier.value" :label="tier.label" :value="tier.value" />
                </el-select>
                <el-button v-if="singleTargets.length > 1" text type="danger" @click="removeTarget(singleTargets, i)">删除</el-button>
              </div>
            </div>
            <div class="add-row">
              <el-button color="#1fa2ff" plain :disabled="singleTargets.length >= 3" @click="addTarget(singleTargets, 3)">+ 添加目标词条</el-button>
            </div>
          </div>

          <div class="panel">
            <h2 class="panel-title">③ 秘钥使用阈值 p</h2>
            <p class="panel-note">秘钥策略下，按全石头期望衡量，变优概率超过 p 才使用秘钥锁；否则直接用石头洗练。p 越大越节省秘钥。</p>
            <div class="p-row">
              <el-input-number v-model="keyP" :min="0" :max="1" :step="0.01" :precision="2" controls-position="right" style="width: 160px" />
              <span class="p-value-note">当前阈值 {{ keyP }}（0 = 尽可能多用秘钥；1 = 完全不用秘钥）</span>
            </div>
          </div>

          <div class="panel action-panel">
            <div class="action-buttons">
              <el-button color="#1fa2ff" size="large" :loading="computing && resultMode === 'single'" @click="computeSingle">开始计算</el-button>
              <el-button size="large" plain @click="openSingleCompare">对比变更</el-button>
            </div>
            <div v-if="computing && resultMode === 'single'" class="computing-tip">
              正在计算策略，请稍候…
            </div>
            <el-alert
              v-if="errorMsg && resultMode === 'single'"
              class="error-alert"
              type="error"
              :title="errorMsg"
              :closable="false"
              show-icon
            />
            <div class="preview-line">
              <span class="preview-label">当前状态：</span><code>{{ singleCurrentPreview }}</code><br />
              <span class="preview-label">目标词条：</span><code>{{ singleTargetPreview || '（未选择）' }}</code>
              <div class="case-actions">
                <el-button size="small" type="primary" plain @click="copyCase('single')">复制排查码</el-button>
                <span>{{ result?.mode === 'single' ? '含下一步建议' : '仅含当前输入' }}</span>
              </div>
            </div>
          </div>

          <div class="panel compare-panel" v-if="singleCompareOpen">
            <h3 class="panel-title">对比变更（单装备）</h3>
            <p class="panel-note">把洗练后得到的词条填到下方，点击「开始对比」查看新期望与变更前的差别；确定保留后一键替换原装备词条。</p>
            <div class="slot-list">
              <div class="slot-row" v-for="(slot, i) in singleCompareSlots" :key="i">
                <span class="slot-label">栏位{{ i + 1 }}</span>
                <el-select
                  v-model="slot.effect"
                  style="width: 190px"
                  :disabled="i > 0 && singleCompareSlots[0].effect === 'wd'"
                  @change="onCompareSlotChange(singleCompareSlots, i)"
                >
                  <el-option v-for="e in effectOptions" :key="e.code" :label="e.name" :value="e.code" />
                </el-select>
                <el-select
                  v-model="slot.tier"
                  style="width: 170px"
                  :disabled="slot.effect === 'wd' || (i > 0 && singleCompareSlots[0].effect === 'wd')"
                  placeholder="选择阶数"
                >
                  <el-option v-for="t in tierOptions(slot.effect)" :key="t.value" :label="t.label" :value="t.value" />
                </el-select>
                <el-checkbox v-model="slot.locked" :disabled="lockDisabled({ slots: singleCompareSlots }, i)">已锁定</el-checkbox>
              </div>
            </div>
            <div class="compare-actions">
              <el-button color="#1fa2ff" :loading="compareLoading && compareMode === 'single'" @click="computeSingleCompare">开始对比</el-button>
              <el-button type="success" :disabled="!singleCompareResult || (compareLoading && compareMode === 'single')" @click="applySingleCompare">一键替换原装备词条</el-button>
            </div>
            <div v-if="compareLoading && compareMode === 'single'" class="computing-tip">{{ compareProgress || '正在计算对比…' }}</div>
            <div v-if="singleCompareResult" class="compare-result">
              <div class="compare-row">
                <span class="compare-label">变更前期望：</span>
                <span class="compare-cost">{{ singleCompareResult.baseCost }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-label">变更后期望：</span>
                <span class="compare-cost">{{ singleCompareResult.newCost }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-label">全石头期望差：</span>
                <span :class="diffClass(singleCompareResult.deltaStone)">{{ fmtNum(singleCompareResult.deltaStone) }}</span>
                <span class="compare-verdict" :class="singleCompareResult.verdictClass">{{ singleCompareResult.verdictText }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-label">秘钥策略差：</span>
                <span>{{ fmtNum(singleCompareResult.deltaKeyStone) }} 石头 / {{ fmtNum(singleCompareResult.deltaKeys) }} 秘钥</span>
              </div>
              <p class="note">负数为变更后更省；全石头期望为主要比较口径。</p>
            </div>
          </div>

          <div class="panel result-panel" v-if="result && result.mode === 'single'">
            <h2 class="panel-title">计算结果</h2>
            <div v-if="isDone" class="done-banner">当前装备已满足目标词条，无需操作（d0）。</div>
            <template v-else>
              <div class="action-section">
                <h4>允许秘钥时的下一步操作</h4>
                <ol class="action-list">
                  <li v-for="(tok, idx) in singleKeyTokens" :key="idx">{{ translateToken(tok, 'single', false) }}</li>
                </ol>
                <AffixForecast v-if="result.preview" :data="result.preview" />
                <p class="note">注：秘钥锁为一次性，本次洗练后自动解除；按全石头期望衡量，变优概率超过 p 才使用秘钥锁，否则回退用石头锁/直接洗练。解锁免费。</p>
              </div>

              <div class="action-section">
                <h4>全石头策略的下一步操作</h4>
                <ol class="action-list">
                  <li v-for="(tok, idx) in singleStoneTokens" :key="idx">{{ translateToken(tok, 'single', true) }}</li>
                </ol>
                <AffixForecast v-if="result.stonePreview" :data="result.stonePreview" />
                <p class="note">注：石头锁为永久锁定，可在后续洗练前免费解除；解锁免费。</p>
              </div>

              <div class="cost-grid">
                <div class="cost-item">
                  <div class="cost-num">{{ costParts.allStone }}</div>
                  <div class="cost-label">全石头期望（石头）</div>
                </div>
                <div class="cost-item">
                  <div class="cost-num">{{ costParts.keyStone }}</div>
                  <div class="cost-label">秘钥策略石头期望</div>
                </div>
                <div class="cost-item">
                  <div class="cost-num">{{ costParts.keys }}</div>
                  <div class="cost-label">秘钥期望</div>
                </div>
              </div>
            </template>

            <div class="meta-line" v-if="result.approx">合并组合较多，阶数分组估算，概率和期望供参考。</div>
            <div class="meta-line" v-if="result.stateCount">压缩状态数：{{ result.stateCount }}</div>

            <div class="time-section" v-if="expectedDays">
              <h4>期望攒资源时间（按每日产出）</h4>
              <div class="time-row" v-if="ruleVersion !== 'global'">
                <span class="time-server">国服（3.3877 石头/天，18 秘钥/天）</span>
                <span class="time-val">秘钥策略 {{ fmtDays(expectedDays.cn.key) }} ｜ 全石头 {{ fmtDays(expectedDays.cn.stone) }}</span>
              </div>
              <div class="time-row" v-if="ruleVersion === 'global'">
                <span class="time-server">国际服（每日 {{ intDailyRuns }} 次：{{ intRateText.stone }} 石头/天，{{ intRateText.key }} 秘钥/天）</span>
                <span class="time-val">秘钥策略 {{ fmtDays(expectedDays.int.key) }} ｜ 全石头 {{ fmtDays(expectedDays.int.stone) }}</span>
              </div>
              <p class="note">秘钥策略按两种资源同时攒、取较慢者估算；实际天数随每日掉落浮动。</p>
              <p class="note" v-if="ruleVersion === 'global'">国际服每日产出 = 单次（1.4033 石头 + 6 秘钥）× 每日拦截次数；3 次即 4.21 石头 / 18 秘钥。</p>
            </div>
          </div>
        </el-tab-pane>

        <!-- ==================== 角色装备词条计算 ==================== -->
        <el-tab-pane label="角色装备词条计算" name="character" lazy>
          <div class="panel save-panel">
            <h3 class="panel-title">存档/读取</h3>
            <div class="save-row">
              <el-button color="#1fa2ff" @click="openAkaDialog">读取阿卡数据</el-button>
              <el-button plain class="case-import" :disabled="computing || compareLoading" title="从剪贴板导入排查码" @click="importCase" @paste.prevent="importCase">导入排查码</el-button>
              <!-- <el-button plain :disabled="!akaSaveEnabled" :loading="akaSaving" @click="confirmSaveToAka">保存到阿卡</el-button> -->
            </div>
            <p class="note">「读取阿卡数据」从阿卡拉取角色并直接加载四件装备</p><!--  ；「保存到阿卡」将四件装备写回阿卡（需先读取角色，目标词条不参与）。-->
            <p v-if="akaLoadedLabel" class="note" style="color:#1fa2ff; font-weight:bold;">当前读取：{{ akaLoadedLabel }}</p>
          </div>

          <div class="panel">
            <h2 class="panel-title">① 四件装备当前状态</h2>
            <p class="panel-note">每件装备的选择规则与单装备一致；目标按四件装备属性合计计算。</p>
            <div class="gear-grid">
              <div class="gear-card" v-for="(gear, g) in characterGears" :key="g">
                <h3 class="gear-title">装备{{ gearNames[g] }}</h3>
                <div class="slot-list">
                  <div class="slot-row" v-for="(slot, i) in gear.slots" :key="i">
                    <span class="slot-label">栏位{{ i + 1 }}</span>
                    <el-select
                      v-model="slot.effect"
                      style="width: 160px"
                      :disabled="i > 0 && gear.slots[0].effect === 'wd'"
                      @change="onSlotEffectChange(gear, i)"
                    >
                      <el-option v-for="e in effectOptions" :key="e.code" :label="e.name" :value="e.code" />
                    </el-select>
                    <el-select
                      v-model="slot.tier"
                      style="width: 140px"
                      :disabled="slot.effect === 'wd' || (i > 0 && gear.slots[0].effect === 'wd')"
                      placeholder="阶数"
                    >
                      <el-option v-for="t in tierOptions(slot.effect)" :key="t.value" :label="t.label" :value="t.value" />
                    </el-select>
                    <el-checkbox v-model="slot.locked" :disabled="lockDisabled(gear, i)">锁定</el-checkbox>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="panel">
            <h2 class="panel-title">② 角色目标词条（最多 5 个，四件装备合计）</h2>
            <p class="panel-note">每行可多选词条，四件上的阶数累加。同件出现多条只算覆盖一件。每一行的目标都要满足。</p>
            <div class="preset-row">
              <span class="preset-label">一键设置：</span>
              <el-button size="small" @click="applyCharacterTargetPreset('uy')">优越</el-button>
              <el-button size="small" @click="applyCharacterTargetPreset('uygj')">优攻</el-button>
              <el-button size="small" @click="applyCharacterTargetPreset('uygjdr')">优攻弹</el-button>
            </div>
            <div class="slot-list">
              <div class="slot-row" v-for="(t, i) in characterTargets" :key="i">
                <span class="slot-label">目标{{ i + 1 }}</span>
                <el-select v-model="t.effects" multiple style="width: 220px" placeholder="选择词条（可多选）">
                  <el-option v-for="e in availableEffects(characterTargets, i)" :key="e.code" :label="e.name" :value="e.code" />
                </el-select>
                <el-select v-model="t.tier" style="width: 230px" :disabled="!t.effects || !t.effects.length" placeholder="选择总阶数">
                  <el-option v-for="opt in charTierOptions(t.effects, t.minGears)" :key="opt.value" :disabled="opt.disabled" :label="opt.label" :value="opt.value" />
                </el-select>
                <el-select :model-value="t.minGears || 1" @update:model-value="setTargetCoverage(t, $event)"
                  aria-label="最低覆盖件数" style="width: 134px" :disabled="!t.effects?.length">
                  <el-option label="覆盖不限" :value="1" />
                  <el-option v-for="n in [2, 3, 4]" :key="n" :label="'至少 ' + n + ' 件'" :value="n" />
                </el-select>
                <span v-if="t.effects?.length" class="coverage" :class="{ missing: coveredGears(t) < (t.minGears || 1) }">已覆盖 {{ coveredGears(t) }} 件<template v-if="t.minGears > 1"> · 总阶数最低 {{ t.minGears }} 阶</template></span>
                <el-button v-if="characterTargets.length > 1" text type="danger" @click="removeTarget(characterTargets, i)">删除</el-button>
              </div>
            </div>
            <div class="add-row">
              <el-button color="#1fa2ff" plain :disabled="characterTargets.length >= 5" @click="addTarget(characterTargets, 5, 44)">+ 添加目标词条</el-button>
            </div>
            <div class="rule-note">
              每件至少贡献 1 阶。选择「至少 4 件」时，低于 4 阶的目标会自动调到 4 阶。每行最多 60 阶，合计最多 180 阶，四件共 12 栏。
            </div>
            <div class="algorithm-note">
              单一词条按四件状态精确求解。多目标和合并词条会比较不同分配，估算洗出额外阶数后能省下的资源。
            </div>
          </div>

          <div class="panel">
            <h2 class="panel-title">③ 秘钥使用阈值 p</h2>
            <p class="panel-note">秘钥策略下，按全石头期望衡量，变优概率超过 p 才使用秘钥锁；否则直接用石头洗练。p 越大越节省秘钥。</p>
            <div class="p-row">
              <el-input-number v-model="keyP" :min="0" :max="1" :step="0.01" :precision="2" controls-position="right" style="width: 160px" />
              <span class="p-value-note">当前阈值 {{ keyP }}（0 = 尽可能多用秘钥；1 = 完全不用秘钥）</span>
            </div>
            <div class="p-row" style="margin-top: 10px;">
              <el-checkbox v-model="usePrecise">使用更精确策略计算</el-checkbox>
              <span class="p-value-note">多目标和合并词条会搜索更多分配方案。手机计算较慢时可取消勾选。</span>
            </div>
          </div>

          <div class="panel action-panel">
            <div class="action-buttons">
              <el-button color="#1fa2ff" size="large" :loading="computing && resultMode === 'character'" @click="computeCharacter">开始计算</el-button>
              <el-button size="large" plain @click="openCharCompare">对比变更</el-button>
            </div>
            <div v-if="computing && resultMode === 'character'" class="computing-tip">
              <span class="spinner"></span>
              {{ progressText }}（已用时 {{ elapsed }} 秒）
              <el-button size="small" type="danger" plain style="margin-left: 10px;" @click="cancelCompute">取消计算</el-button>
            </div>
            <el-alert
              v-if="errorMsg && resultMode === 'character'"
              class="error-alert"
              type="error"
              :title="errorMsg"
              :closable="false"
              show-icon
            />
            <div class="preview-line">
              <span class="preview-label">当前状态：</span>
              <code v-for="(line, gi) in characterCurrentLines" :key="gi" class="preview-block">{{ line }}</code>
              <span class="preview-label">目标词条：</span><code>{{ characterTargetPreview || '（未选择）' }}</code>
              <div class="case-actions">
                <el-button size="small" type="primary" plain @click="copyCase('character')">复制排查码</el-button>
                <span>{{ result?.mode === 'character' ? '含下一步建议' : '仅含当前输入' }}</span>
              </div>
            </div>
          </div>

          <div class="panel compare-panel" v-if="charCompareOpen">
            <h3 class="panel-title">对比变更（角色）</h3>
            <p class="panel-note">选择要对比的装备，把洗练后得到的词条填入下方，点击「开始对比」查看整角色新期望与变更前的差别；确定保留后一键替换该装备词条。</p>
            <div class="slot-row">
              <span class="slot-label">选择装备</span>
              <el-select v-model="charCompareGear" style="width: 140px" @change="onCharCompareGearChange">
                <el-option v-for="g in 4" :key="g" :label="'装备' + gearNames[g - 1]" :value="g - 1" />
              </el-select>
            </div>
            <div class="slot-list" style="margin-top: 10px;">
              <div class="slot-row" v-for="(slot, i) in charCompareSlots" :key="i">
                <span class="slot-label">栏位{{ i + 1 }}</span>
                <el-select
                  v-model="slot.effect"
                  style="width: 190px"
                  :disabled="i > 0 && charCompareSlots[0].effect === 'wd'"
                  @change="onCompareSlotChange(charCompareSlots, i)"
                >
                  <el-option v-for="e in effectOptions" :key="e.code" :label="e.name" :value="e.code" />
                </el-select>
                <el-select
                  v-model="slot.tier"
                  style="width: 170px"
                  :disabled="slot.effect === 'wd' || (i > 0 && charCompareSlots[0].effect === 'wd')"
                  placeholder="选择阶数"
                >
                  <el-option v-for="t in tierOptions(slot.effect)" :key="t.value" :label="t.label" :value="t.value" />
                </el-select>
                <el-checkbox v-model="slot.locked" :disabled="lockDisabled({ slots: charCompareSlots }, i)">已锁定</el-checkbox>
              </div>
            </div>
            <div class="compare-actions">
              <el-button color="#1fa2ff" :loading="compareLoading && compareMode === 'character'" @click="computeCharCompare">开始对比</el-button>
              <el-button type="success" :disabled="!charCompareResult || (compareLoading && compareMode === 'character')" @click="applyCharCompare">一键替换原装备词条</el-button>
            </div>
            <div v-if="compareLoading && compareMode === 'character'" class="computing-tip">{{ compareProgress || '正在计算对比…' }}</div>
            <div v-if="charCompareResult" class="compare-result">
              <div class="compare-row">
                <span class="compare-label">变更前期望：</span>
                <span class="compare-cost">{{ charCompareResult.baseCost }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-label">变更后期望：</span>
                <span class="compare-cost">{{ charCompareResult.newCost }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-label">全石头期望差：</span>
                <span :class="diffClass(charCompareResult.deltaStone)">{{ fmtNum(charCompareResult.deltaStone) }}</span>
                <span class="compare-verdict" :class="charCompareResult.verdictClass">{{ charCompareResult.verdictText }}</span>
              </div>
              <div class="compare-row">
                <span class="compare-label">秘钥策略差：</span>
                <span>{{ fmtNum(charCompareResult.deltaKeyStone) }} 石头 / {{ fmtNum(charCompareResult.deltaKeys) }} 秘钥</span>
              </div>
              <p class="note">负数为变更后更省；全石头期望为主要比较口径。</p>
            </div>
          </div>

          <div class="panel result-panel" v-if="result && result.mode === 'character'">
            <h2 class="panel-title">计算结果</h2>
            <div v-if="isDone" class="done-banner">当前角色已满足目标词条，无需操作（d0）。</div>
            <p v-if="!isDone" class="dynamic-tip">
              {{ adaptive ? '分别计算先洗哪一件最省石头，差额按后续采用最优策略估算。' : '「本轮参考」允许把部分目标分给其他装备，洗法可能与单独计算不同。其余建议按各件的初始目标计算。' }}
              每洗一次，更新词条后再计算下一步。
            </p>
            <div v-for="group in characterStrategies" :key="group.title" class="action-section">
              <h4 v-if="!isDone">{{ group.title }}</h4>
              <div class="gear-action-list">
                <div v-for="ga in group.rows" :key="ga.gear" class="gear-action-row" :class="{ complete: ga.done }">
                  <div class="gear-action-gear">
                    装备{{ gearNames[ga.gear - 1] }}
                    <span v-if="ga.badge" class="gear-badge">{{ ga.badge }}</span>
                  </div>
                  <span v-if="ga.done" class="gear-action-done gear-action-body">
                    {{ ga.unassigned ? '未分配目标，无需洗练' : '已达标' }}
                  </span>
                  <div v-else class="gear-action-body">
                    <div v-if="ga.extraStone > 1e-8" class="gear-context">
                      先洗这件，期望多用 {{ ga.extraStone < 0.01 ? '不足 0.01' : fmtNum(ga.extraStone) }} 石
                    </div>
                    <div v-if="ga.local && ga.target" class="gear-context">本件目标 · {{ gearTargetLabel(ga.target) }}</div>
                    <ol class="action-list">
                      <li v-for="(tok, idx) in ga.tokens" :key="idx">{{ translateToken(tok, 'character', group.stone) }}</li>
                    </ol>
                    <AffixForecast v-if="ga.preview" :data="ga.preview" :local="ga.local" :adaptive="adaptive" character />
                  </div>
                </div>
              </div>
              <p v-if="!adaptive && !isDone" class="note">
                {{ group.stone ? '石头锁为永久锁定，后续洗练前可免费解除。' : '秘钥锁在本次洗练后自动解除。按全石头期望衡量，变优概率超过 p 才使用秘钥锁。' }}
              </p>
            </div>

            <template v-if="!isDone">
              <div class="cost-grid">
                <div class="cost-item">
                  <div class="cost-num">{{ costParts.allStone }}</div>
                  <div class="cost-label">全石头期望（石头）</div>
                </div>
                <div class="cost-item">
                  <div class="cost-num">{{ costParts.keyStone }}</div>
                  <div class="cost-label">秘钥策略石头期望</div>
                </div>
                <div class="cost-item">
                  <div class="cost-num">{{ costParts.keys }}</div>
                  <div class="cost-label">秘钥期望</div>
                </div>
              </div>
            </template>

            <div class="meta-line" v-if="result.approx">多目标与合并目标为近似估算。已比较 {{ result.graph.plans }} 个初始方案，评估 {{ result.graph.branches }} 个后续分配。<span v-if="result.groupedTiers">合并组合较多，部分阶数已分组估算。</span></div>
            <div class="gear-detail" v-if="result.detail && result.detail.length">
              <h4>初始参考分配与单件期望</h4>
              <p class="detail-note">下列消耗按每件的初始目标估算。洗出额外阶数后会重新分配，单件之和可能与上方动态总期望不同。</p>
              <div class="gear-detail-row" v-for="d in result.detail" :key="d.gear">
                <span class="detail-gear">装备{{ gearNames[d.gear - 1] }}</span>
                <div class="detail-sub">
                  <template v-if="d.subTargets === d.keyTargets">{{ gearTargetLabel(d.subTargets) }}</template>
                  <template v-else>
                    <div>全石头 · {{ gearTargetLabel(d.subTargets) }}</div>
                    <div>允许秘钥 · {{ gearTargetLabel(d.keyTargets) }}</div>
                  </template>
                </div>
                <div class="detail-cost">
                  <div>全石头 <b>{{ fmtNum(d.expected.stoneOnly) }} 石</b></div>
                  <div>允许秘钥 <b>{{ fmtNum(d.expected.withKeysStone) }} 石 + {{ fmtNum(d.expected.withKeysKeys) }} 秘钥</b></div>
                </div>
              </div>
            </div>
            <div class="meta-line" v-if="result.graph?.stoneOnlyStates">
              求解规模：全石头 {{ result.graph.stoneOnlyStates }} 状态 / 允许秘钥 {{ result.graph.withKeysStates }} 状态
            </div>

            <div class="time-section" v-if="expectedDays">
              <h4>期望攒资源时间（按每日产出）</h4>
              <div class="time-row" v-if="ruleVersion !== 'global'">
                <span class="time-server">国服（3.3877 石头/天，18 秘钥/天）</span>
                <span class="time-val">秘钥策略 {{ fmtDays(expectedDays.cn.key) }} ｜ 全石头 {{ fmtDays(expectedDays.cn.stone) }}</span>
              </div>
              <div class="time-row" v-if="ruleVersion === 'global'">
                <span class="time-server">国际服（每日 {{ intDailyRuns }} 次：{{ intRateText.stone }} 石头/天，{{ intRateText.key }} 秘钥/天）</span>
                <span class="time-val">秘钥策略 {{ fmtDays(expectedDays.int.key) }} ｜ 全石头 {{ fmtDays(expectedDays.int.stone) }}</span>
              </div>
              <p class="note">秘钥策略按两种资源同时攒、取较慢者估算；实际天数随每日掉落浮动。</p>
              <p class="note" v-if="ruleVersion === 'global'">国际服每日产出 = 单次（1.4033 石头 + 6 秘钥）× 每日拦截次数；3 次即 4.21 石头 / 18 秘钥。</p>
            </div>
          </div>
        </el-tab-pane>

        <!-- ==================== 洗词条模拟器 ==================== -->
        <el-tab-pane label="洗词条模拟器" name="simulator" lazy>
          <AffixSimulator ref="simulatorRef" :rule-version="ruleVersion" @read-aka="openAkaForSimulator" />
        </el-tab-pane>
      </el-tabs>

      <!-- ==================== 阿卡第三方 API 对话框 ==================== -->
      <el-dialog v-model="akaDialogVisible" title="读取阿卡数据" width="min(680px, 94vw)">
        <div class="aka-api-row">
          <el-input
            v-model="akaApiKey"
            type="password"
            show-password
            clearable
            placeholder="请输入阿卡 API Key"
            style="flex: 1;"
            @keyup.enter="fetchAkaCharacters(0)"
          />
          <el-button plain @click="saveAkaApiKey()">保存 Key</el-button>
          <el-button color="#1fa2ff" :loading="akaLoadingCN" :disabled="!akaApiKey.trim()" @click="fetchAkaCharacters(0)">获取国服角色数据</el-button>
          <el-button color="#1fa2ff" :loading="akaLoadingInt" :disabled="!akaApiKey.trim()" @click="fetchAkaCharacters(1)">获取外服角色数据</el-button>
        </div>
        <p class="note">输入 API Key 后才能获取数据；Key 会保存在浏览器本地缓存。国服/外服数据分别独立保存。</p>

        <div v-if="akaError" class="aka-error">{{ akaError }}</div>

        <div v-if="!akaCharactersCN.length && !akaCharactersInt.length" class="save-empty">
          {{ akaApiKey.trim() ? '暂无角色数据，请点击上方「获取国服/外服角色数据」' : '请先输入 API Key' }}
        </div>

        <template v-else>
          <!-- 国服 -->
          <div class="aka-server-section">
            <div class="aka-server-title">国服</div>
            <div v-if="akaCharactersCN.length === 0" class="aka-server-empty">暂无国服数据，请点击上方「获取国服角色数据」</div>
            <div v-else-if="akaDialogMode === 'character'" class="aka-char-grid">
              <el-button v-for="c in akaCharactersCN" :key="'cn-' + c.characterName" @click="loadAkaCharacter(c)">{{ c.characterName }}</el-button>
            </div>
            <div v-else class="aka-char-grid">
              <el-button v-for="c in akaCharactersCN" :key="'cn-' + c.characterName" :type="akaSelectedChar === c ? 'primary' : ''" @click="akaSelectedChar = c">{{ c.characterName }}</el-button>
            </div>
          </div>

          <!-- 外服 -->
          <div class="aka-server-section">
            <div class="aka-server-title">外服</div>
            <div v-if="akaCharactersInt.length === 0" class="aka-server-empty">暂无外服数据，请点击上方「获取外服角色数据」</div>
            <div v-else-if="akaDialogMode === 'character'" class="aka-char-grid">
              <el-button v-for="c in akaCharactersInt" :key="'int-' + c.characterName" @click="loadAkaCharacter(c)">{{ c.characterName }}</el-button>
            </div>
            <div v-else class="aka-char-grid">
              <el-button v-for="c in akaCharactersInt" :key="'int-' + c.characterName" :type="akaSelectedChar === c ? 'primary' : ''" @click="akaSelectedChar = c">{{ c.characterName }}</el-button>
            </div>
          </div>

          <!-- 单装备版：选中角色后显示装备选择 -->
          <div v-if="akaDialogMode !== 'character' && akaSelectedChar" class="aka-gear-grid">
            <div class="aka-gear-title">选择「{{ akaSelectedChar.characterName }}」的装备：</div>
            <el-button v-for="i in 4" :key="i" @click="loadAkaGear(akaSelectedChar, i - 1)">
              装备{{ gearNames[i - 1] }}（{{ AKA_SLOT_NAMES[i - 1] }}）
            </el-button>
          </div>
        </template>
      </el-dialog>

      <div class="footer-section">
        <div class="footer-content">
          <div class="instructions">
            <h3>注意事项</h3>
            <div class="instruction-grid">
              <div class="instruction-item">
                <div class="instruction-text">
                  本计算器仅用于估计词条期望和大致给出最优策略，不一定为绝对正确的策略，任何使用本计算器造成的石头/秘钥消耗由您本人自行承担
                </div>
              </div>
            </div>
          </div>

          <div class="contact-info">
            <h3>制作信息</h3>
            <div class="contact-platforms">
              <div class="contact-item">
                <div class="contact-platform">制作</div>
                <div class="contact-id">zbxzbx98</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as THREE from 'three'
import NET from 'vanta/src/vanta.net'
import AffixForecast from '../components/AffixForecast.vue'
import { encodeCase, formatAdvice } from '../affix_share.mjs'
import { copyCaseText, readClipboardCase } from '../affix_share_ui.js'
import AffixSimulator from '../components/AffixSimulator.vue'
import { fetchAkaCharacterList } from '../affix_aka.js'
import { ARK_ORIGIN2 } from '../arcana_api.js'
import { TIER_VALUES, charTierOptions, setTargetCoverage } from '../affix_tier_ranges.js'
// 内联 Worker（Blob）：构建产物不再依赖外部 worker / 算法文件，
// 也避免使用 import.meta（IIFE 构建下不可用），支持双击打开 html 使用
import AffixWorker from '../workers/affix.worker.js?worker&inline'

/* ==================== 词条与数值常量（来自《代号规定和已有算法.txt》） ==================== */

const EFFECTS = [
  { code: 'uy', name: '优越代码伤害' },
  { code: 'gj', name: '攻击力' },
  { code: 'bs', name: '暴击伤害' },
  { code: 'fy', name: '防御力' },
  { code: 'xl', name: '蓄力伤害' },
  { code: 'xs', name: '蓄力速度' },
  { code: 'bj', name: '暴击率' },
  { code: 'mz', name: '命中率' },
  { code: 'dr', name: '最大装弹数' },
]

const EFFECT_NAME = Object.fromEntries(EFFECTS.map(e => [e.code, e.name]))

// 错误提示/子目标中的代号 -> 中文
const EFFECT_CN = {
  uy: '优越代码伤害',
  gj: '攻击力',
  bs: '暴击伤害',
  fy: '防御力',
  xl: '蓄力伤害',
  xs: '蓄力速度',
  bj: '暴击率',
  mz: '命中率',
  dr: '最大装弹数',
  wd: '空词条',
}

function gearTargetLabel(targets) {
  if (!targets) return '无要求'
  return translateCodes(targets).replaceAll('或', '＋').replace(/(\d+)/g, ' $1 阶').replaceAll(',', '、 ')
}

function translateCodes(text) {
  if (typeof text !== 'string') return text
  let s = text
  // 合并目标形式：多个代号直接拼接 + 阶数，如 bsbj11 / 2bsbj13
  s = s.replace(/((?:uy|gj|bs|fy|xl|xs|bj|mz|dr){2,})(\d+)/g, (_, codes, num) => {
    const names = codes.match(/uy|gj|bs|fy|xl|xs|bj|mz|dr/g).map(c => EFFECT_CN[c])
    return names.join('或') + num
  })
  for (const [code, cn] of Object.entries(EFFECT_CN)) {
    // 0uy11 / 1gj13 形式（锁定状态 + 代号 + 阶数）
    s = s.replace(new RegExp('([01])' + code + '(\\d+)', 'g'), '$1' + cn + '$2')
    // uy13 / gj5 形式（代号 + 阶数）
    s = s.replace(new RegExp('(?<![a-z0-9])' + code + '(?=\\d+)', 'g'), cn)
    // 纯代号
    s = s.replace(new RegExp('(?<![a-z0-9])' + code + '(?![a-z0-9])', 'g'), cn)
  }
  return s
}

const gearNames = ['一', '二', '三', '四']

/* ==================== 表单状态 ==================== */

const activeTab = ref('single')

const blankSlot = () => ({ effect: 'wd', tier: 0, locked: false })
const blankGear = () => ({ slots: [blankSlot(), blankSlot(), blankSlot()] })
// 目标：effects 为多选词条代号数组（同一行多选合并为同一目标）
// 单装备默认 13 阶；角色目标默认 44 阶（13 阶对角色来说太低）
const blankTarget = (tier = 13) => ({ effects: [], tier })

const singleGear = ref(blankGear())
const characterGears = ref([blankGear(), blankGear(), blankGear(), blankGear()])
const singleTargets = ref([blankTarget()])
const characterTargets = ref([blankTarget(44)])

// 秘钥使用概率阈值 p（0~1，默认 0.1）：
// 秘钥策略下，仅当本次洗练有超过 p 的概率到达更优状态时才使用秘钥锁
const keyP = ref(0.1)

// 角色版多目标和合并目标的搜索预算
const usePrecise = ref(true)

/* ---------- 洗练规则版本（国服版 / 国际服版 / 旧版）：三个 Tab 共用 ---------- */

const RULE_VERSION_KEY = 'affix_rule_version'
// 国际服每日拦截次数（3/4/5 次），只影响“期望攒资源时间”的每日产出
const INT_DAILY_RUNS_KEY = 'affix_int_daily_runs'
// 'cn' = 国服版（默认，已同步国际服新洗练规则；每日产出按国服估算）
// 'global' = 国际服版（新洗练规则；每日产出按国际服拦截次数估算）
// 'legacy' = 旧版（已弃用的旧规则，仅作留存纪念；每日产出按国服估算）
const ruleVersion = ref('cn')
const intDailyRuns = ref(3)

// 求解器里 'global' 代表新规则（完全相同时重抽数值），'cn' 代表旧规则。
// 国服版与国际服版都用新规则，只有旧版才把 'cn' 交给求解器。
const solverRuleVersion = computed(() => (ruleVersion.value === 'legacy' ? 'cn' : 'global'))

const ruleVersionHint = computed(() => {
  if (ruleVersion.value === 'legacy') {
    return '旧版规则已弃用，仅做留存纪念（改造可能获得与该栏相同的词条/数值）'
  }
  if (ruleVersion.value === 'global') {
    return '国际服：改造结果与该栏原结果完全相同时，重抽一次数值（不会再抽到原数值）'
  }
  return '国服：已同步国际服洗练规则（改造结果与该栏原结果完全相同时，重抽一次数值）；每日产出仍按国服估算'
})

function loadRuleVersion() {
  try {
    const raw = localStorage.getItem(RULE_VERSION_KEY)
    if (raw === 'cn' || raw === 'global' || raw === 'legacy') ruleVersion.value = raw
    const runs = Number(localStorage.getItem(INT_DAILY_RUNS_KEY))
    if (INT_DAILY_RUN_OPTIONS.includes(runs)) intDailyRuns.value = runs
  } catch (e) {
    // 读取失败时静默保持默认（国服版 / 3 次）
  }
}

function saveRuleVersion() {
  try {
    localStorage.setItem(RULE_VERSION_KEY, String(ruleVersion.value))
    localStorage.setItem(INT_DAILY_RUNS_KEY, String(intDailyRuns.value))
  } catch (e) {
    // 静默失败：保持内存中的值
  }
}

watch([ruleVersion, intDailyRuns], () => {
  if (!importingCase) saveRuleVersion()
})

const computing = ref(false)
const resultMode = ref('')
const progressText = ref('')
const elapsed = ref(0)
const result = shallowRef(null)
const adaptive = computed(() => result.value?.graph?.mode === 'adaptive')
const errorMsg = ref('')

// 对比变更
const singleCompareOpen = ref(false)
const singleCompareSlots = ref([blankSlot(), blankSlot(), blankSlot()])
const singleCompareResult = ref(null)
const charCompareOpen = ref(false)
const charCompareGear = ref(0)
const charCompareSlots = ref([blankSlot(), blankSlot(), blankSlot()])
const charCompareResult = ref(null)
const compareLoading = ref(false)
const compareMode = ref('')
const compareProgress = ref('')

let worker = null
let requestId = 0
let elapsedTimer = null
let lastSingleSig = ''
let lastCharSig = ''
let compareReqId = 0
let currentCompareReqId = 0
const pendingCompare = new Map()

/* ==================== 计算属性 / 工具函数 ==================== */

const effectOptions = [
  { code: 'wd', name: '空词条' },
  ...EFFECTS,
]

// effect 可以是单个代号，也可以是合并目标的多选代号数组
function tierOptions(effect) {
  const codes = Array.isArray(effect) ? effect : (effect ? [effect] : [])
  if (!codes.length || codes[0] === 'wd') return []
  const merged = codes.length > 1
  return TIER_VALUES[codes[0]].map((v, idx) => ({
    value: idx + 1,
    label: merged ? `阶数${idx + 1}` : `阶数${idx + 1}（${v}）`,
  }))
}

// 其他目标行已选用的词条不可再选（全局不允许重复）
function availableEffects(targets, index) {
  const taken = []
  for (let i = 0; i < targets.length; i++) {
    if (i === index) continue
    const t = targets[i]
    if (t.effects && t.effects.length) taken.push(...t.effects)
  }
  return EFFECTS.filter(e => !taken.includes(e.code))
}

function addTarget(targets, max, tier = 13) {
  if (targets.length >= max) return
  targets.push(blankTarget(tier))
}

function removeTarget(targets, index) {
  if (targets.length <= 1) return
  targets.splice(index, 1)
}

// 角色目标一键设置预设
const CHARACTER_TARGET_PRESETS = {
  uy: [[['uy'], 44]],
  uygj: [[['uy'], 44], [['gj'], 44]],
  uygjdr: [[['uy'], 44], [['gj'], 44], [['dr'], 22]],
}

function applyCharacterTargetPreset(key) {
  const preset = CHARACTER_TARGET_PRESETS[key]
  if (!preset) return
  characterTargets.value = preset.map(([effects, tier]) => ({ effects: [...effects], tier }))
  result.value = null
}

function lockedCount(gear) {
  return gear.slots.filter(s => s.locked).length
}

function lockDisabled(gear, i) {
  const slot = gear.slots[i]
  if (slot.effect === 'wd') return true
  if (i > 0 && gear.slots[0].effect === 'wd') return true
  return lockedCount(gear) >= 2 && !slot.locked
}

function onSlotEffectChange(gear, i) {
  const slot = gear.slots[i]
  if (slot.effect === 'wd') {
    slot.tier = 0
    slot.locked = false
  } else if (!slot.tier || slot.tier < 1 || slot.tier > 15) {
    slot.tier = 1
  }
  if (i === 0 && slot.effect === 'wd') {
    gear.slots[1] = blankSlot()
    gear.slots[2] = blankSlot()
  }
}

function slotToken(slot) {
  return `${slot.locked ? 1 : 0}${slot.effect}${slot.effect === 'wd' ? 0 : slot.tier}`
}

function gearToken(gear) {
  return gear.slots.map(slotToken).join(',')
}

// 目标 token：多选词条代号直接拼接 + 阶数，如 bsbj11
function coveredGears(t) {
  return characterGears.value.filter(g => g.slots.some(s => t.effects.includes(s.effect) && s.tier > 0)).length
}

function targetToken(t) {
  if (!t.effects || !t.effects.length) return ''
  return t.effects.join('') + t.tier + (t.minGears > 1 ? '@' + t.minGears : '')
}

const singleCurrentPreview = computed(() => gearToken(singleGear.value))
const singleTargetPreview = computed(() =>
  singleTargets.value.filter(t => t.effects && t.effects.length).map(targetToken).join(',')
)
const characterCurrentLines = computed(() =>
  characterGears.value.map(gearToken)
)
const characterTargetPreview = computed(() =>
  characterTargets.value.filter(t => t.effects && t.effects.length).map(targetToken).join(',')
)

/* ==================== 阿卡第三方 API 存档 ==================== */

// 阿卡 statNo（词条编号）↔ 计算器词条代号
// 0 优越、1 命中、2 装弹、3 攻击、4 蓄伤、5 蓄速、6 暴率、7 暴伤、8 防御
const STAT_NO_TO_CODE = { 0: 'uy', 1: 'mz', 2: 'dr', 3: 'gj', 4: 'xl', 5: 'xs', 6: 'bj', 7: 'bs', 8: 'fy' }
const CODE_TO_STAT_NO = { uy: 0, mz: 1, dr: 2, gj: 3, xl: 4, xs: 5, bj: 6, bs: 7, fy: 8 }
const AKA_SLOT_NAMES = ['头', '衣', '手', '鞋']

const AKA_API_BASE = ARK_ORIGIN2 + '/third/bot/nikke/v1'
const AKA_KEY_STORAGE_KEY = 'affix_aka_apikey'
const AKA_CHARS_CN_KEY = 'affix_aka_chars_cn'
const AKA_CHARS_INT_KEY = 'affix_aka_chars_int'

const akaDialogVisible = ref(false)
const akaApiKey = ref('')
const akaCharactersCN = ref([])
const akaCharactersInt = ref([])
const akaSelectedChar = ref(null)   // 单装备流程：先选角色
const akaLoadingCN = ref(false)
const akaLoadingInt = ref(false)
const akaSaving = ref(false)
const akaError = ref('')
const akaKeyLoaded = ref(false)     // 是否已从存储加载过 Key
const loadedAkaSingle = ref(null)   // { characterName, slotNo }
const loadedAkaChar = ref(null)     // { characterName }

// 阿卡对话框的目标：calc = 计算器面板；simulator = 洗词条模拟器
const simulatorRef = ref(null)
const akaTarget = ref('calc')
const akaDialogMode = ref('single') // 对话框内列表流程：single / character

const akaSaveEnabled = computed(() =>
  activeTab.value === 'single' ? !!loadedAkaSingle.value : !!loadedAkaChar.value
)

const akaLoadedLabel = computed(() => {
  if (activeTab.value === 'single') {
    const l = loadedAkaSingle.value
    return l ? `${l.characterName}（装备${gearNames[l.slotNo ?? 0]}）` : ''
  }
  const l = loadedAkaChar.value
  return l ? l.characterName : ''
})

// 词条栏位 -> 阿卡 statInfos
function gearToStatInfos(slots) {
  const statInfos = []
  slots.forEach((slot, i) => {
    if (slot.effect && slot.effect !== 'wd') {
      statInfos.push({ index: i, statNo: CODE_TO_STAT_NO[slot.effect], statValueLevel: slot.tier })
    }
  })
  return statInfos
}

// 阿卡 statInfos -> 词条栏位
function statInfosToSlots(statInfos) {
  const slots = [blankSlot(), blankSlot(), blankSlot()]
  for (const s of statInfos || []) {
    const code = STAT_NO_TO_CODE[s.statNo]
    if (code && s.index >= 1 && s.index <= 3) {
      slots[s.index - 1] = { effect: code, tier: Number(s.statValueLevel) || 0, locked: false }
    }
  }
  return slots
}

function characterInfoToGears(equipmentInfos) {
  const gears = [blankGear(), blankGear(), blankGear(), blankGear()]
  for (const info of equipmentInfos || []) {
    const idx = Number(info.slotNo)
    if (idx >= 0 && idx < 4) gears[idx] = { slots: statInfosToSlots(info.statInfos) }
  }
  return gears
}

// 读取/保存 API Key：浏览器本地缓存
async function loadAkaApiKey() {
  try {
    return localStorage.getItem(AKA_KEY_STORAGE_KEY) || ''
  } catch (e) { return '' }
}

async function saveAkaApiKey(silent = false) {
  const key = akaApiKey.value.trim()
  if (!key) {
    if (!silent) ElMessage.warning('请输入 API Key')
    return false
  }
  try {
    localStorage.setItem(AKA_KEY_STORAGE_KEY, key)
  } catch (e) {
    if (!silent) ElMessage.error('API Key 保存失败')
    return false
  }
  if (!silent) ElMessage.success('API Key 已保存（本地缓存）')
  return true
}

function loadAkaCharsCache() {
  try {
    const raw = localStorage.getItem(AKA_CHARS_CN_KEY)
    if (raw) {
      const list = JSON.parse(raw)
      if (Array.isArray(list)) akaCharactersCN.value = list
    }
  } catch (e) { /* 缓存损坏忽略 */ }
  try {
    const raw = localStorage.getItem(AKA_CHARS_INT_KEY)
    if (raw) {
      const list = JSON.parse(raw)
      if (Array.isArray(list)) akaCharactersInt.value = list
    }
  } catch (e) { /* 缓存损坏忽略 */ }
}

async function showAkaDialog(target, dialogMode) {
  akaTarget.value = target
  akaDialogMode.value = dialogMode
  akaError.value = ''
  akaSelectedChar.value = null
  if (!akaKeyLoaded.value) {
    akaApiKey.value = await loadAkaApiKey()
    akaKeyLoaded.value = true
  }
  loadAkaCharsCache()
  akaDialogVisible.value = true
}

async function openAkaDialog() {
  await showAkaDialog('calc', activeTab.value === 'single' ? 'single' : 'character')
}

function openAkaForSimulator(simMode) {
  showAkaDialog('simulator', simMode === 'character' ? 'character' : 'single')
}

async function fetchAkaCharacters(serverType = 0) {
  const key = akaApiKey.value.trim()
  if (!key) {
    ElMessage.warning('请先输入 API Key')
    return
  }
  await saveAkaApiKey(true)
  const isInt = serverType === 1
  if (isInt) akaLoadingInt.value = true
  else akaLoadingCN.value = true
  akaError.value = ''
  try {
    const characters = await fetchAkaCharacterList(key, serverType)
    if (isInt) akaCharactersInt.value = characters
    else akaCharactersCN.value = characters
    const cacheKey = isInt ? AKA_CHARS_INT_KEY : AKA_CHARS_CN_KEY
    try { localStorage.setItem(cacheKey, JSON.stringify(characters)) } catch (e) { /* 忽略 */ }
    ElMessage.success('已获取' + (isInt ? '外服' : '国服') + ' ' + characters.length + ' 个角色')
  } catch (e) {
    akaError.value = e.message || '请求失败'
    ElMessage.error(akaError.value)
  } finally {
    if (isInt) akaLoadingInt.value = false
    else akaLoadingCN.value = false
  }
}

// 角色版：直接加载四件装备
function loadAkaCharacter(c) {
  if (akaTarget.value === 'simulator') {
    simulatorRef.value && simulatorRef.value.applyAkaCharacter(characterInfoToGears(c.equipmentInfos), c.characterName)
  } else {
    characterGears.value = characterInfoToGears(c.equipmentInfos)
    loadedAkaChar.value = { characterName: c.characterName }
    result.value = null
  }
  akaDialogVisible.value = false
  akaSelectedChar.value = null
  ElMessage.success('已加载角色「' + c.characterName + '」')
}

// 单装备版：加载选中的那件装备
function loadAkaGear(c, slotNo) {
  const info = (c.equipmentInfos || []).find(x => Number(x.slotNo) === slotNo) || { slotNo, statInfos: [] }
  const gear = { slots: statInfosToSlots(info.statInfos) }
  if (akaTarget.value === 'simulator') {
    simulatorRef.value && simulatorRef.value.applyAkaGear(gear, slotNo, c.characterName)
  } else {
    singleGear.value = gear
    loadedAkaSingle.value = { characterName: c.characterName, slotNo }
    result.value = null
  }
  akaDialogVisible.value = false
  akaSelectedChar.value = null
  ElMessage.success('已加载「' + c.characterName + '」装备' + gearNames[slotNo])
}

async function confirmSaveToAka() {
  if (!akaSaveEnabled.value) {
    ElMessage.warning('请先通过「读取阿卡数据」加载角色')
    return
  }
  try {
    await ElMessageBox.confirm('此操作会覆盖阿卡原始数据，请谨慎用此功能', '保存到阿卡', {
      confirmButtonText: '确认覆盖',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch (e) { return }
  await saveToAka()
}

async function saveToAka() {
  const isSingle = activeTab.value === 'single'
  const loaded = isSingle ? loadedAkaSingle.value : loadedAkaChar.value
  if (!loaded) {
    ElMessage.warning('请先通过「读取阿卡数据」加载角色')
    return
  }
  const key = akaApiKey.value.trim()
  if (!key) {
    ElMessage.warning('缺少 API Key，请先点击「读取阿卡数据」输入')
    return
  }

  let equipmentInfos
  if (isSingle) {
    equipmentInfos = [{ slotNo: loaded.slotNo ?? 0, statInfos: gearToStatInfos(singleGear.value.slots) }]
  } else {
    equipmentInfos = characterGears.value.map((g, idx) => ({
      slotNo: idx,
      statInfos: gearToStatInfos(g.slots),
    }))
  }
  const payload = [{ characterName: loaded.characterName, equipmentInfos }]

  akaSaving.value = true
  try {
    const resp = await fetch(AKA_API_BASE + '/updateUserCharacter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': key },
      body: JSON.stringify(payload),
    })
    if (resp.status === 403) throw new Error('API Key 无效或已过期（403）')
    if (!resp.ok) throw new Error('保存失败（HTTP ' + resp.status + '）')
    const data = await resp.json().catch(() => ({}))
    if (data && data.success === false) throw new Error(data.message || '保存失败')
    ElMessage.success('已保存到阿卡')
  } catch (e) {
    ElMessage.error(e.message || '保存失败')
  } finally {
    akaSaving.value = false
  }
}

/* ==================== 校验 ==================== */

function validateLocks(gear, gearNo) {
  if (lockedCount(gear) > 2) {
    return `装备${gearNo}最多只能锁定 2 个栏位。`
  }
  return null
}

function validateSingle() {
  for (const gear of [singleGear.value]) {
    const err = validateLocks(gear, 1)
    if (err) return err
  }
  return validateTargets(singleTargets.value, 3, 15)
}

function validateCharacter() {
  for (let g = 0; g < 4; g++) {
    const err = validateLocks(characterGears.value[g], g + 1)
    if (err) return err
  }
  return validateTargets(characterTargets.value, 5, 60)
}

function validateTargets(targets, max, maxTier) {
  const list = targets.filter(t => t.effects && t.effects.length)
  if (!list.length) return '请至少选择 1 个目标词条。'
  if (list.length > max) return `目标词条最多允许选择 ${max} 个。`

  const seen = new Set()
  for (const t of list) {
    // 同一行内不应有重复（el-select 已防），全局不允许重复
    for (const code of t.effects) {
      if (seen.has(code)) {
        return `词条「${EFFECT_NAME[code]}」在多个目标中重复，所有词条不允许重复。`
      }
      seen.add(code)
    }
    if (!Number.isInteger(t.tier) || t.tier < 1 || t.tier > maxTier) {
      return `目标词条「${t.effects.map(c => EFFECT_NAME[c]).join('或')}」的阶数需在 1~${maxTier} 之间。`
    }
  }

  if (maxTier === 60) {
    const sum = list.reduce((s, t) => s + t.tier, 0)
    if (sum > 180) return `全部目标词条总阶数为 ${sum}，超过上限 180。`
    const slots = list.reduce((s, t) => s + Math.max(t.minGears || 1, Math.ceil(t.tier / 15)), 0)
    if (slots > 12) {
      return `按覆盖件数和单栏最高 15 阶计算，共需要 ${slots} 个词条栏位，超过四件装备合计 12 栏。`
    }
  }

  return null
}

/* ==================== 计算 ==================== */

// 无后续请求时释放整个计算堆，避免连续计算在手机端积累内存。
function releaseWorker() {
  if (!worker) return
  worker.terminate()
  worker = null
  for (const pending of pendingCompare.values()) pending.reject(new Error('计算已中止'))
  pendingCompare.clear()
}

function ensureWorker() {
  if (worker) return worker
  worker = new AffixWorker()
  worker.onmessage = handleWorkerMessage
  worker.onerror = (e) => {
    stopElapsed()
    computing.value = false
    errorMsg.value = '计算进程异常：' + (e.message || (e.filename ? e.filename + ':' + (e.lineno || 0) : '未知错误'))
    releaseWorker()
  }
  return worker
}

function handleWorkerMessage(e) {
  const msg = e.data
  if (!msg) return

  // 对比变更请求
  const cmp = pendingCompare.get(msg.id)
  if (cmp) {
    if (msg.progress) {
      if (msg.id === currentCompareReqId) {
        compareProgress.value = formatProgress(msg.progress)
      }
      return
    }
    pendingCompare.delete(msg.id)
    if (!computing.value && !pendingCompare.size) releaseWorker()
    if (msg.ok) cmp.resolve(msg.result)
    else cmp.reject(new Error(msg.error))
    return
  }

  if (msg.id !== requestId) return

  if (msg.progress) {
    progressText.value = formatProgress(msg.progress)
    return
  }

  stopElapsed()
  computing.value = false
  if (!pendingCompare.size) releaseWorker()
  if (msg.ok) {
    result.value = { ...msg.result, mode: resultMode.value }
    errorMsg.value = ''
  } else {
    result.value = null
    errorMsg.value = translateCodes(msg.error || '计算失败，请检查输入。')
  }
}

function formatProgress(info) {
  const phase = info.phase || ''
  const mode = phase.includes('key') ? '允许秘钥' : '全石头'
  if (phase === 'allocation') return '正在计算装备' + info.gear + '洗练后的分配…'
  if (phase === 'compare') {
    return '正在对比分配方案，请稍候…'
  }
  if (phase.startsWith('gear')) {
    return `正在求解装备${info.gear ?? '?'}/${info.total ?? 4}…`
  }
  if (phase.startsWith('build')) {
    return `构建状态空间（${mode}）… 已展开 ${info.expanded ?? 0} 个状态`
  }
  if (phase.startsWith('value')) {
    return `价值迭代（${mode}）第 ${info.iteration ?? '?'} 轮…`
  }
  return JSON.stringify(info)
}

function startElapsed() {
  elapsed.value = 0
  stopElapsed()
  elapsedTimer = setInterval(() => elapsed.value++, 1000)
}

function stopElapsed() {
  if (elapsedTimer) {
    clearInterval(elapsedTimer)
    elapsedTimer = null
  }
}

function requestCompute(payload) {
  if (computing.value) cancelCompute()

  result.value = null
  errorMsg.value = ''
  computing.value = true
  resultMode.value = payload.type
  progressText.value = payload.type === 'character' ? '准备中…' : '正在计算最优策略…'

  requestId += 1
  const id = requestId
  startElapsed()
  ensureWorker().postMessage({
    id,
    type: payload.type,
    current: payload.current,
    target: payload.target,
    options: { p: keyP.value, usePrecise: usePrecise.value, ruleVersion: solverRuleVersion.value },
  })
}

function computeSingle() {
  const err = validateSingle()
  if (err) {
    ElMessage.error(err)
    return
  }
  lastSingleSig = singleSig()
  requestCompute({
    type: 'single',
    current: singleCurrentPreview.value,
    target: singleTargetPreview.value,
  })
}

function computeCharacter() {
  const err = validateCharacter()
  if (err) {
    ElMessage.error(err)
    return
  }
  lastCharSig = charSig()
  requestCompute({
    type: 'character',
    current: characterCurrentLines.value.join('/'),
    target: characterTargetPreview.value,
  })
}

function cancelCompute() {
  stopElapsed()
  computing.value = false
  progressText.value = ''
  releaseWorker()
}

/* ==================== 对比变更 ==================== */

function singleSig() {
  return [singleCurrentPreview.value, singleTargetPreview.value, solverRuleVersion.value, keyP.value].join('||')
}

function charSig() {
  return [characterCurrentLines.value.join('/'), characterTargetPreview.value, solverRuleVersion.value, keyP.value, usePrecise.value].join('||')
}

function openSingleCompare() {
  singleCompareOpen.value = true
  singleCompareSlots.value = singleGear.value.slots.map(s => ({ ...s }))
  singleCompareResult.value = null
}

function openCharCompare() {
  charCompareOpen.value = true
  syncCharCompareSlots()
  charCompareResult.value = null
}

function syncCharCompareSlots() {
  charCompareSlots.value = characterGears.value[charCompareGear.value].slots.map(s => ({ ...s }))
}

function onCharCompareGearChange() {
  syncCharCompareSlots()
  charCompareResult.value = null
}

function onCompareSlotChange(list, i) {
  onSlotEffectChange({ slots: list }, i)
}

function runCompare(type, current, target) {
  return new Promise((resolve, reject) => {
    const id = ++compareReqId
    currentCompareReqId = id
    pendingCompare.set(id, { resolve, reject })
    ensureWorker().postMessage({
      id,
      type,
      current,
      target,
      options: { preview: false, p: keyP.value, usePrecise: usePrecise.value, ruleVersion: solverRuleVersion.value },
    })
  })
}

async function computeSingleCompare() {
  const target = singleTargetPreview.value
  if (!target) {
    ElMessage.error('请先选择目标词条。')
    return
  }
  compareLoading.value = true
  compareMode.value = 'single'
  compareProgress.value = ''
  try {
    const newCurrent = singleCompareSlots.value.map(slotToken).join(',')
    let baseCost = null
    if (result.value && result.value.mode === 'single' && lastSingleSig === singleSig()) {
      baseCost = result.value.cost
    } else {
      compareProgress.value = '正在计算变更前期望…'
      const base = await runCompare('single', singleCurrentPreview.value, target)
      baseCost = base.cost
    }
    compareProgress.value = '正在计算变更后期望…'
    const next = await runCompare('single', newCurrent, target)
    singleCompareResult.value = buildCompareResult(baseCost, next.cost)
  } catch (e) {
    ElMessage.error('对比计算失败：' + translateCodes(e && e.message ? e.message : String(e)))
    singleCompareResult.value = null
  } finally {
    compareLoading.value = false
    compareProgress.value = ''
  }
}

async function computeCharCompare() {
  const target = characterTargetPreview.value
  if (!target) {
    ElMessage.error('请先选择目标词条。')
    return
  }
  compareLoading.value = true
  compareMode.value = 'character'
  compareProgress.value = ''
  try {
    const newCurrent = characterGears.value
      .map((g, gi) => (gi === charCompareGear.value ? charCompareSlots.value.map(slotToken).join(',') : gearToken(g)))
      .join('/')
    let baseCost = null
    if (result.value && result.value.mode === 'character' && lastCharSig === charSig()) {
      baseCost = result.value.cost
    } else {
      compareProgress.value = '正在计算变更前期望…'
      const base = await runCompare('character', characterCurrentLines.value.join('/'), target)
      baseCost = base.cost
    }
    compareProgress.value = '正在计算变更后期望…'
    const next = await runCompare('character', newCurrent, target)
    charCompareResult.value = buildCompareResult(baseCost, next.cost)
  } catch (e) {
    ElMessage.error('对比计算失败：' + translateCodes(e && e.message ? e.message : String(e)))
    charCompareResult.value = null
  } finally {
    compareLoading.value = false
    compareProgress.value = ''
  }
}

function applySingleCompare() {
  singleGear.value.slots = singleCompareSlots.value.map(s => ({ ...s }))
  singleCompareOpen.value = false
  singleCompareResult.value = null
  result.value = null
  ElMessage.success('已替换原装备词条，可重新开始计算。')
}

function applyCharCompare() {
  const gear = characterGears.value[charCompareGear.value]
  gear.slots = charCompareSlots.value.map(s => ({ ...s }))
  charCompareOpen.value = false
  charCompareResult.value = null
  result.value = null
  ElMessage.success(`已替换装备${gearNames[charCompareGear.value]}的词条，可重新开始计算。`)
}

function parseCostParts(c) {
  const m = String(c || '').match(/^([\d.]+)\/([\d.]+)-([\d.]+)$/)
  if (!m) return null
  return { allStone: parseFloat(m[1]), keyStone: parseFloat(m[2]), keys: parseFloat(m[3]) }
}

function buildCompareResult(baseCost, newCost) {
  const b = parseCostParts(baseCost)
  const n = parseCostParts(newCost)
  if (!b || !n) {
    return {
      baseCost,
      newCost,
      deltaStone: NaN,
      deltaKeyStone: NaN,
      deltaKeys: NaN,
      verdictText: '无法比较',
      verdictClass: '',
    }
  }
  const deltaStone = n.allStone - b.allStone
  const deltaKeyStone = n.keyStone - b.keyStone
  const deltaKeys = n.keys - b.keys
  let verdictText = '持平'
  let verdictClass = ''
  if (deltaStone < -1e-9) {
    verdictText = '变更后更优'
    verdictClass = 'better'
  } else if (deltaStone > 1e-9) {
    verdictText = '变更后更差'
    verdictClass = 'worse'
  }
  return { baseCost, newCost, deltaStone, deltaKeyStone, deltaKeys, verdictText, verdictClass }
}

function fmtNum(x) {
  if (!Number.isFinite(x)) return '-'
  if (Math.abs(x - Math.round(x)) < 1e-9) return String(Math.round(x))
  return x.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function diffClass(x) {
  if (!Number.isFinite(x)) return ''
  return x <= 0 ? 'diff-good' : 'diff-bad'
}

/* ==================== 结果展示 ==================== */

// 操作概率对应计算时的装备和规则，切换输入后不展示旧建议。
watch([singleSig, charSig], ([single, character]) => {
  const changed = mode => mode === 'single' ? single !== lastSingleSig : character !== lastCharSig
  if (result.value && changed(result.value.mode)) result.value = null
  if (computing.value && changed(resultMode.value)) cancelCompute()
})

const isDone = computed(() => {
  if (!result.value) return false
  return !result.value.action || result.value.action === 'd0'
})

const costParts = computed(() => {
  const s = String(result.value?.cost || '')
  const m = s.match(/^([\d.]+)\/([\d.]+)-([\d.]+)$/)
  if (!m) return { allStone: s || '-', keyStone: '-', keys: '-' }
  return { allStone: m[1], keyStone: m[2], keys: m[3] }
})

/* ==================== 期望攒资源时间 ==================== */

// 每日资源产出：国服 / 国际服
const DAILY_RATE = {
  cn: { stone: 3.3877, key: 18 },
}

// 国际服：每日拦截次数可选 3/4/5 次，单次产出为 1.4033 石头 + 6 秘钥，
// 每日产出 = 单次产出 × 次数（3 次即原先的 4.21 石头 / 18 秘钥）。
// 用 4.21/3 作单次基数，保证 3 次时与原默认值完全一致。
const INT_DAILY_RUN_OPTIONS = [3, 4, 5]
const INT_DAILY_PER_RUN = { stone: 4.21 / 3, key: 6 }

const intDailyRate = computed(() => ({
  stone: INT_DAILY_PER_RUN.stone * intDailyRuns.value,
  key: INT_DAILY_PER_RUN.key * intDailyRuns.value,
}))

// 每日产出展示：最多 4 位小数，去掉多余的 0
function fmtRate(v) {
  return String(Number(v.toFixed(4)))
}

const intRateText = computed(() => ({
  stone: fmtRate(intDailyRate.value.stone),
  key: fmtRate(intDailyRate.value.key),
}))

const expectedDays = computed(() => {
  const r = result.value
  if (!r || !r.expected) return null
  const allStone = Number(r.expected.stoneOnly)
  const keyStone = Number(r.expected.withKeysStone)
  const keys = Number(r.expected.withKeysKeys)
  if (!Number.isFinite(allStone) || !Number.isFinite(keyStone) || !Number.isFinite(keys)) return null
  // 已经达标（全部为 0）时不展示
  if (allStone <= 1e-9 && keyStone <= 1e-9 && keys <= 1e-9) return null
  const calc = (rate) => ({
    // 秘钥策略：石头与秘钥并行攒，取较慢者
    key: Math.max(keyStone / rate.stone, keys / rate.key),
    // 全石头策略：只攒石头
    stone: allStone / rate.stone,
  })
  return {
    cn: calc(DAILY_RATE.cn),
    int: calc(intDailyRate.value),
  }
})

function fmtDays(d) {
  if (!Number.isFinite(d)) return '-'
  return '约 ' + d.toFixed(1).replace(/\.0$/, '') + ' 天'
}

// 单装备：把“先免费解锁”合并进策略列表的第一步
const singleKeyTokens = computed(() => {
  const r = result.value
  if (!r || r.mode !== 'single') return []
  return [
    ...(r.preUnlock || []).map(n => 'u' + n),
    ...actionTokens(r.action),
  ]
})

const singleStoneTokens = computed(() => {
  const r = result.value
  if (!r || r.mode !== 'single') return []
  return [
    ...(r.stoneOnlyPreUnlock || []).map(n => 'u' + n),
    ...actionTokens(r.stoneOnlyAction),
  ]
})

function actionTokens(actionStr) {
  if (!actionStr) return []
  return String(actionStr).split(',').map(s => s.trim()).filter(Boolean)
}

// 角色版：四件装备各自的下一步动作
// 保持装备原始顺序。单目标可直接比较四件的首步代价，多目标只标出方案参考。
const characterStrategies = computed(() => {
  const r = result.value
  if (r?.mode !== 'character') return []
  const actions = r.gearActions || []
  const tied = actions.filter(ga => ga.extraStone <= 1e-8).length > 1

  function strategy(title, stone) {
    const first = (stone ? r.stoneOnlyAction : r.action)?.[0]
    const rows = actions.map(ga => {
      const tokens = stone ? ga.stoneTokens : ga.keyTokens
      const done = tokens[0] === 'd0'
      const detail = r.detail?.[ga.gear - 1]
      const target = stone ? detail?.subTargets : detail?.keyTargets
      let badge = ''
      if (!done && adaptive.value && ga.extraStone <= 1e-8) badge = tied ? '并列最低' : '期望最低'
      if (!done && !adaptive.value && first === String(ga.gear)) badge = '本轮参考'
      return {
        gear: ga.gear, tokens, done, badge, target, extraStone: ga.extraStone,
        unassigned: !isDone.value && target === '',
        local: stone ? ga.localStone : ga.localKey,
        preview: stone ? ga.stonePreview : ga.preview,
      }
    })
    return { title, stone, rows }
  }

  if (isDone.value || adaptive.value) return [strategy('四件装备的下一步 · 两种策略相同', false)]
  return [strategy('允许秘钥时的下一步操作', false), strategy('全石头策略的下一步操作', true)]
})

// 排查码只取当前页签的输入和仍然有效的建议，不读取账号或存档。
function copyCase(mode) {
  const single = mode === 'single'
  try {
    const code = encodeCase({
      gears: single ? [singleGear.value] : characterGears.value,
      targets: single ? singleTargets.value : characterTargets.value,
      ruleVersion: ruleVersion.value,
      intDailyRuns: intDailyRuns.value,
      p: keyP.value,
      usePrecise: usePrecise.value,
    })
    let advice = ''
    if (result.value?.mode === mode) {
      advice = formatAdvice(single ? [
        { rows: [{ tokens: singleKeyTokens.value }] },
        { rows: [{ tokens: singleStoneTokens.value }], stone: true },
      ] : characterStrategies.value)
    }
    return copyCaseText(code, advice)
  } catch {
    ElMessage.error('当前输入无法生成排查码，请检查装备和目标词条。')
  }
}

// 导入只填表。跳过本轮偏好写入，避免把别人的设置保存为自己的默认值。
let importingCase = false
let clipboardRequest = 0
async function importCase(event) {
  const id = ++clipboardRequest
  const button = event.currentTarget
  const data = await readClipboardCase(event)
  if (id !== clipboardRequest || !button.isConnected) return
  if (!data || computing.value || compareLoading.value) return
  importingCase = true
  activeTab.value = data.mode
  ruleVersion.value = data.ruleVersion
  intDailyRuns.value = data.intDailyRuns
  keyP.value = data.p
  if (data.mode === 'single') {
    singleGear.value = data.gears[0]
    singleTargets.value = data.targets.length ? data.targets : [blankTarget()]
    singleCompareOpen.value = false
    singleCompareResult.value = null
    loadedAkaSingle.value = null
  } else {
    characterGears.value = data.gears
    characterTargets.value = data.targets.length ? data.targets : [blankTarget(44)]
    usePrecise.value = data.usePrecise
    charCompareOpen.value = false
    charCompareResult.value = null
    loadedAkaChar.value = null
  }
  result.value = null
  errorMsg.value = ''
  await nextTick()
  importingCase = false
  ElMessage.success(data.mode === 'single' ? '已导入单装备输入' : '已导入四件装备输入')
}

function translateToken(tok, mode, isStone = false) {
  const num = ['', '一', '二', '三', '四']
  if (tok === 'd0') return '已经达标，无需操作'

  if (mode === 'character') {
    let m = tok.match(/^([1-4])(s|u|S)([1-3])$/)
    if (m) {
      if (m[2] === 'u') return `免费解锁第${num[+m[1]]}件装备第${m[3]}栏`
      if (m[2] === 'S') return `锁定第${num[+m[1]]}件装备第${m[3]}栏（永久石头锁）`
      return `锁定第${num[+m[1]]}件装备第${m[3]}栏（${isStone ? '永久石头锁' : '一次性秘钥锁'}）`
    }
    m = tok.match(/^([1-4])(xg|sz)$/)
    if (m) {
      return `第${num[+m[1]]}件装备${m[2] === 'xg' ? '变更效果' : '变更数值'}`
    }
    return tok
  }

  let m = tok.match(/^([suS])([1-3])$/)
  if (m) {
    if (m[1] === 'u') return `免费解锁第${m[2]}栏`
    if (m[1] === 'S') return `锁定第${m[2]}栏（永久石头锁）`
    return `锁定第${m[2]}栏（${isStone ? '永久石头锁' : '一次性秘钥锁'}）`
  }
  if (tok === 'xg') return '变更效果（重新随机未锁定栏位的词条效果）'
  if (tok === 'sz') return '变更数值（重新随机未锁定栏位的词条数值）'
  return tok
}

/* ==================== 背景与生命周期 ==================== */

const vantaRef = ref()
let vantaEffect
let backgroundFrame

// 先绘制可操作的表单，再启动 WebGL。背景不可用时仍能正常计算。
function startBackground() {
  if (!vantaRef.value) return
  try {
    vantaEffect = NET({
      el: vantaRef.value,
      THREE: THREE,
      mouseControls: true,
      touchControls: true,
      gyroControls: false,
      minHeight: 200.0,
      minWidth: 200.0,
      scale: 1.0,
      scaleMobile: 1.0,
      color: 0xc7d1e8,
      backgroundColor: 0xffffff,
      points: 13.0,
      maxDistance: 21.0,
      spacing: 16.0,
    })
  } catch (error) {
    console.warn('洗练页背景加载失败', error)
  }
}

onMounted(() => {
  backgroundFrame = requestAnimationFrame(() => {
    backgroundFrame = requestAnimationFrame(startBackground)
  })
  // 洗练规则版本（国服版 / 国际服版）：三个 Tab 共用，读取本地存储
  loadRuleVersion()
})

onUnmounted(() => {
  cancelAnimationFrame(backgroundFrame)
  if (vantaEffect) vantaEffect.destroy()
  stopElapsed()
  releaseWorker()
})
</script>

<style scoped>
.vanta-bg {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
}

.content-wrapper {
  position: relative;
  z-index: 1;
  min-height: 100vh;
  padding-bottom: 30px;
}

h1 {
  text-align: center;
  margin: 0 0 20px;
  padding-top: 20px;
}

/* 洗练规则版本切换（三个 Tab 共用） */
.rule-switch-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex-wrap: wrap;
  margin: 0 auto 14px;
  padding: 8px 14px;
  max-width: 1200px;
  width: fit-content;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid #e3ecf7;
  border-radius: 10px;
}

.rule-switch-label {
  color: #333;
  font-weight: bold;
  font-size: 14px;
}

.rule-switch-hint {
  color: #999;
  font-size: 12px;
}

.rule-switch-hint.is-deprecated {
  color: #e6a23c;
  font-weight: 600;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
}

.main-tabs {
  border-radius: 12px;
  overflow: hidden;
}

.panel {
  background: rgba(255, 255, 255, 0.92);
  border-radius: 10px;
  padding: 18px 20px;
  margin-bottom: 18px;
}

.panel-title {
  margin: 0 0 8px;
  font-size: 18px;
  color: #1fa2ff;
}

.panel-note {
  margin: 0 0 14px;
  color: #666;
  font-size: 13px;
}

.slot-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.slot-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.coverage { font-size: 12px; color: #2857be; }
.coverage.missing { color: #b66318; }
.slot-label {
  min-width: 52px;
  font-weight: bold;
  color: #333;
}

.add-row {
  margin-top: 12px;
}

.preset-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.preset-label {
  color: #666;
  font-size: 13px;
  font-weight: bold;
}

.gear-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.gear-card {
  background: #f7faff;
  border: 1px solid #e3ecf7;
  border-radius: 10px;
  padding: 14px;
}

.gear-title {
  margin: 0 0 12px;
  font-size: 16px;
  color: #3553ff;
}

.action-panel {
  text-align: center;
}

.action-buttons {
  display: flex;
  justify-content: center;
  gap: 14px;
  flex-wrap: wrap;
}

.computing-tip {
  margin-top: 12px;
  color: #3553ff;
  font-weight: bold;
}

.error-alert {
  margin-top: 14px;
  text-align: left;
}

.compare-panel {
  border: 1px solid #e3ecf7;
  background: #fbfdff;
}

.compare-actions {
  margin-top: 14px;
  display: flex;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.compare-result {
  margin-top: 14px;
  background: #f7faff;
  border: 1px solid #e3ecf7;
  border-radius: 8px;
  padding: 10px 14px;
  line-height: 1.9;
}

.compare-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.compare-label {
  min-width: 110px;
  color: #666;
}

.compare-cost {
  font-weight: bold;
  color: #1fa2ff;
}

.compare-verdict {
  margin-left: 8px;
  font-weight: bold;
  font-size: 13px;
  padding: 1px 10px;
  border-radius: 10px;
}

.compare-verdict.better {
  color: #529b2e;
  background: #f0f9eb;
}

.compare-verdict.worse {
  color: #f56c6c;
  background: #fef0f0;
}

.diff-good {
  color: #67c23a !important;
  font-weight: bold;
}

.diff-bad {
  color: #f56c6c !important;
  font-weight: bold;
}

.spinner {
  display: inline-block;
  width: 14px;
  height: 14px;
  margin-right: 6px;
  border: 2px solid #3553ff;
  border-top-color: transparent;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  vertical-align: -2px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.preview-line {
  margin-top: 14px;
  text-align: left;
  background: #f4f6fa;
  border-radius: 8px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.8;
}

.case-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
  color: #526784;
  font-size: 12px;
}

.save-row .case-import {
  margin-left: 0;
}

.preview-label {
  color: #888;
  font-weight: bold;
}

.preview-block {
  display: block;
}

code {
  color: #1fa2ff;
  font-family: Consolas, Monaco, monospace;
}

.rule-note {
  margin-top: 12px;
  padding: 10px 12px;
  background: #fff7e6;
  border-left: 4px solid #ffb800;
  border-radius: 6px;
  color: #8a6100;
  font-size: 13px;
  line-height: 1.7;
}

.algorithm-note {
  margin-top: 12px;
  padding: 10px 12px;
  background: #eef6ff;
  border-left: 4px solid #1fa2ff;
  border-radius: 6px;
  color: #35537a;
  font-size: 13px;
  line-height: 1.7;
}

.p-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.p-value-note {
  color: #888;
  font-size: 13px;
}

.time-section {
  margin-top: 18px;
  background: #f7faff;
  border: 1px solid #e3ecf7;
  border-radius: 8px;
  padding: 12px 14px;
}

.time-section h4 {
  margin: 0 0 10px;
  color: #333;
}

.time-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 4px 0;
  border-bottom: 1px dashed #e3ecf7;
}

.time-row:last-of-type {
  border-bottom: none;
}

.time-server {
  color: #666;
  font-size: 13px;
  flex: 1 1 220px;
}

.time-val {
  color: #1fa2ff;
  font-weight: bold;
  font-size: 14px;
}

.result-panel {
  background: #fbfdff;
  border: 1px solid #e3ecf7;
}

.done-banner {
  padding: 16px;
  text-align: center;
  background: #f0f9eb;
  border: 1px solid #b3e19d;
  border-radius: 8px;
  color: #529b2e;
  font-weight: bold;
}

.cost-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
  margin: 14px 0;
}

.cost-item {
  text-align: center;
  background: #fff;
  border: 1px solid #e3ecf7;
  border-radius: 10px;
  padding: 14px 8px;
}

.cost-num {
  font-size: 26px;
  font-weight: bold;
  color: #1fa2ff;
}

.cost-label {
  margin-top: 6px;
  color: #888;
  font-size: 13px;
}

.action-section {
  margin-top: 16px;
}

.action-section h4 {
  margin: 0 0 8px;
  color: #333;
}

.action-list {
  margin: 0;
  padding-left: 22px;
  line-height: 2;
}

/* 角色版：四件装备各自的下一步动作 */
.dynamic-tip {
  margin: 8px 0;
  font-size: 14px;
  color: #235697;
  line-height: 1.65;
}
@media (max-width: 540px) {
  .gear-action-list .gear-action-row:not(.complete) { display: block; }
  .gear-action-gear { display: block; }
}

.gear-action-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gear-action-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  background: #f7faff;
  border: 1px solid #e3ecf7;
  border-radius: 8px;
}

.gear-action-gear {
  flex-shrink: 0;
  min-width: 62px;
  font-weight: bold;
  color: #3553ff;
  line-height: 2;
}

.gear-action-body {
  flex: 1;
  min-width: 0;
}

.gear-badge {
  display: inline-block;
  margin-left: 4px;
  padding: 0 7px;
  border-radius: 5px;
  color: #2452a7;
  background: #e4efff;
  font-size: 12px;
  line-height: 1.8;
}

.gear-context {
  font-size: 13px;
  color: #526784;
  line-height: 1.7;
}

.gear-action-done {
  color: #2857be;
  line-height: 2;
}

.note {
  margin: 8px 0 0;
  color: #999;
  font-size: 12px;
}

/* ==================== 存档/读取 + 阿卡 ==================== */

.save-panel {
  border: 1px solid #e3ecf7;
  background: #fbfdff;
}

.save-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.save-empty {
  text-align: center;
  color: #909399;
  padding: 20px 0;
}

.aka-api-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

@media (max-width: 600px) {
  .aka-api-row > .el-input {
    flex: 1 1 100% !important;
  }
}

.aka-error {
  margin: 12px 0;
  padding: 8px 12px;
  color: #f56c6c;
  background: #fef0f0;
  border: 1px solid #fde2e2;
  border-radius: 6px;
  font-size: 13px;
}

.aka-char-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 14px 0;
  max-height: 320px;
  overflow-y: auto;
}

.aka-gear-grid {
  margin-top: 4px;
  padding-top: 12px;
  border-top: 1px dashed #dcdfe6;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.aka-gear-title {
  width: 100%;
  font-weight: bold;
  color: #333;
  margin-bottom: 2px;
}

.aka-server-section {
  margin-bottom: 6px;
}

.aka-server-title {
  font-weight: bold;
  color: #3553ff;
  font-size: 15px;
  margin: 14px 0 8px;
  border-left: 4px solid #1fa2ff;
  padding-left: 8px;
}

.aka-server-empty {
  color: #909399;
  font-size: 13px;
  padding: 4px 0 8px;
}

.meta-line {
  margin-top: 10px;
  color: #666;
  font-size: 13px;
}

.gear-detail {
  margin-top: 14px;
  background: #f7faff;
  border: 1px solid #e3ecf7;
  border-radius: 8px;
  padding: 10px 14px;
}

.gear-detail h4 {
  margin: 0 0 8px;
  color: #333;
}

.detail-note {
  margin: 0;
  color: #65758c;
  font-size: 13px;
  line-height: 1.5;
}

.gear-detail-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 4px 10px;
  line-height: 1.65;
  padding: 9px 0;
  border-bottom: 1px dashed #e3ecf7;
}

.gear-detail-row:last-child {
  border-bottom: none;
}

.detail-gear {
  font-weight: bold;
  color: #3553ff;
  min-width: 64px;
}

.detail-sub {
  color: #333;
  word-break: keep-all;
  overflow-wrap: anywhere;
}

.detail-cost {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  color: #526784;
}

.detail-cost div {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  column-gap: 12px;
}

.detail-cost b {
  margin-left: auto;
  color: #2857be;
}

.footer-section {
  background: linear-gradient(145deg, #fff, #f8fafc);
  border-radius: 20px;
  margin: 80px 15px 15px 15px;
  padding: 20px;
  box-shadow: 0 15px 35px #00000014;
  border: 1px solid rgba(255, 255, 255, 0.8);
  position: relative;
  overflow: hidden;
}

.footer-section:before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: linear-gradient(90deg, #1fa2ff, #3553ff);
}

.footer-content {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 30px;
  align-items: start;
}

.instructions h3,
.contact-info h3 {
  font-size: 1.2em;
  font-weight: 700;
  color: #000;
  margin-bottom: 15px;
  text-align: center;
  border-bottom: 2px solid #e2e8f0;
  padding-bottom: 8px;
}

.instruction-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 15px;
}

.instruction-item {
  padding: 15px;
  background: #667eea0d;
  border-radius: 12px;
  border-left: 4px solid #1fa2ff;
  transition: all 0.3s ease;
}

.instruction-item:hover {
  background: #667eea1a;
  transform: translate(5px);
}

.instruction-text {
  color: #000;
  line-height: 1.6;
  font-weight: 700;
}

.contact-platforms {
  display: grid;
  grid-template-columns: 1fr;
  gap: 15px;
  margin-bottom: 20px;
}

.contact-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 20px;
  background: #667eea0d;
  border-radius: 10px;
  border: 1px solid rgba(102, 126, 234, 0.1);
  transition: all 0.3s ease;
}

.contact-item:hover {
  background: #667eea1a;
  transform: translateY(-2px);
  box-shadow: 0 4px 12px #667eea33;
}

.contact-platform {
  font-weight: 700;
  color: #1fa2ff;
  font-size: 1.1em;
}

.contact-id {
  font-weight: 600;
  color: #000;
  font-size: 1.1em;
}

@media (max-width: 768px) {
  .gear-grid {
    grid-template-columns: 1fr;
  }

  .cost-grid {
    grid-template-columns: 1fr;
  }

  .gear-detail-row {
    grid-template-columns: auto minmax(0, 1fr);
    font-size: 14px;
  }

  .detail-cost {
    grid-column: 1 / -1;
  }

  .slot-row {
    gap: 8px;
  }

  .slot-row :deep(.el-select) {
    width: 100% !important;
    flex: 1 1 100%;
  }

  .footer-content,
  .contact-platforms,
  .instruction-grid {
    grid-template-columns: 1fr;
  }
}
</style>
