import React, { useState, useCallback } from 'react';
import { Grid, Thermometer, Flame, Settings, Gauge, Square, Plus, X, Check, Ban, Trash2, RefreshCw, AlertTriangle, Info } from 'lucide-react';
import useSimulationStore from '../store/useSimulationStore';
import api from '../services/api';
import type { Material, MaterialStatus } from '@shared/types';

const DIFFUSION_MIN = 1e-8;
const DIFFUSION_MAX = 2e-4;

interface NewMaterialForm {
  id: string;
  name: string;
  diffusionCoefficient: string;
  description: string;
  applicationScenario: string;
  sourceRemark: string;
}

const initialForm: NewMaterialForm = {
  id: '',
  name: '',
  diffusionCoefficient: '',
  description: '',
  applicationScenario: '',
  sourceRemark: '',
};

const formatDiffusion = (alpha: number) => {
  if (alpha >= 0.01) return alpha.toFixed(3);
  if (alpha >= 0.0001) return alpha.toFixed(6);
  return alpha.toExponential(2);
};

const isInRange = (value: number) => value >= DIFFUSION_MIN && value <= DIFFUSION_MAX;

const getStatusLabel = (status: MaterialStatus): { text: string; className: string } => {
  switch (status) {
    case 'approved':
      return { text: '已通过', className: 'bg-green-500/20 text-green-400 border-green-500/30' };
    case 'pending':
      return { text: '待确认', className: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' };
    case 'disabled':
      return { text: '已停用', className: 'bg-red-500/20 text-red-400 border-red-500/30' };
  }
};

export const ConfigPanel: React.FC = () => {
  const {
    grid,
    boundaryConditions,
    materialId,
    materials,
    diffusionCoefficient,
    totalSteps,
    playbackSpeed,
    minTemp,
    maxTemp,
    brushSize,
    brushTemperature,
    drawMode,
    setGrid,
    setBoundaryConditions,
    setMaterialId,
    setMaterials,
    setTotalSteps,
    setPlaybackSpeed,
    setTempRange,
    setBrushSize,
    setBrushTemperature,
    setDrawMode,
    setDiffusionCoefficient,
  } = useSimulationStore();

  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState<NewMaterialForm>(initialForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const refreshMaterials = useCallback(async () => {
    try {
      const data = await api.materials.getAll();
      setMaterials(data);
    } catch (err) {
      console.error('Failed to refresh materials:', err);
    }
  }, [setMaterials]);

  const handleGridSizeChange = (dimension: 'width' | 'height', value: number) => {
    const clamped = Math.max(10, Math.min(100, value));
    setGrid({ ...grid, [dimension]: clamped });
  };

  const handleBoundaryChange = (side: 'top' | 'bottom' | 'left' | 'right', value: number) => {
    setBoundaryConditions({ ...boundaryConditions, [side]: value });
  };

  const diffusionValue = form.diffusionCoefficient ? parseFloat(form.diffusionCoefficient) : NaN;
  const showRangeWarning = form.diffusionCoefficient && !isNaN(diffusionValue) && !isInRange(diffusionValue);

  const validateForm = (): boolean => {
    if (!form.id.trim()) {
      setFormError('请输入材料ID');
      return false;
    }
    if (!form.name.trim()) {
      setFormError('请输入材料名称');
      return false;
    }
    if (!form.diffusionCoefficient.trim()) {
      setFormError('请输入扩散系数');
      return false;
    }
    const alpha = parseFloat(form.diffusionCoefficient);
    if (isNaN(alpha)) {
      setFormError('扩散系数必须是有效的数字');
      return false;
    }
    if (alpha <= 0) {
      setFormError('扩散系数必须大于0');
      return false;
    }
    if (!form.applicationScenario.trim()) {
      setFormError('请输入适用场景');
      return false;
    }
    if (!form.sourceRemark.trim()) {
      setFormError('请输入来源备注');
      return false;
    }
    setFormError(null);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const alpha = parseFloat(form.diffusionCoefficient);
      await api.materials.create({
        id: form.id.trim(),
        name: form.name.trim(),
        diffusionCoefficient: alpha,
        description: form.description.trim(),
        applicationScenario: form.applicationScenario.trim(),
        sourceRemark: form.sourceRemark.trim(),
      });
      await refreshMaterials();
      setForm(initialForm);
      setShowAddForm(false);
      setFormError(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '创建材料失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprove = async (id: string) => {
    setActionLoading(id);
    try {
      await api.materials.approve(id);
      await refreshMaterials();
    } catch (err) {
      alert(err instanceof Error ? err.message : '确认失败');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDisable = async (id: string) => {
    if (!confirm('确定要停用此材料吗？停用后将无法在新实验中选择，但历史引用会保留。')) {
      return;
    }
    setActionLoading(id);
    try {
      await api.materials.disable(id);
      await refreshMaterials();
    } catch (err) {
      alert(err instanceof Error ? err.message : '停用失败');
    } finally {
      setActionLoading(null);
    }
  };

  const handleEnable = async (id: string) => {
    setActionLoading(id);
    try {
      await api.materials.enable(id);
      await refreshMaterials();
    } catch (err) {
      alert(err instanceof Error ? err.message : '启用失败');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除此材料吗？只有未被引用的材料才能删除。')) {
      return;
    }
    setActionLoading(id);
    try {
      await api.materials.delete(id);
      await refreshMaterials();
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除失败');
    } finally {
      setActionLoading(null);
    }
  };

  const currentMaterial = materials.find(m => m.id === materialId);

  return (
    <div className="w-80 bg-slate-900/95 backdrop-blur-sm border-r border-slate-700 h-full overflow-y-auto p-4 space-y-6">
      <div className="space-y-2">
        <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
          <Settings className="w-5 h-5 text-blue-400" />
          实验参数配置
        </h2>
        <div className="h-px bg-slate-700" />
      </div>

      <div className="space-y-4">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <Grid className="w-4 h-4 text-blue-400" />
            网格设置
          </h3>
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>网格宽度</span>
                <span className="font-mono">{grid.width}</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={grid.width}
                onChange={(e) => handleGridSizeChange('width', Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>网格高度</span>
                <span className="font-mono">{grid.height}</span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={grid.height}
                onChange={(e) => handleGridSizeChange('height', Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-orange-400" />
            边界温度 (°C)
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
              <div key={side} className="space-y-1">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>
                    {side === 'top' ? '上' : side === 'bottom' ? '下' : side === 'left' ? '左' : '右'}
                  </span>
                  <span className="font-mono">{boundaryConditions[side].toFixed(0)}°</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={boundaryConditions[side]}
                  onChange={(e) => handleBoundaryChange(side, Number(e.target.value))}
                  className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
              <Square className="w-4 h-4 text-purple-400" />
              材料管理
            </h3>
            <div className="flex gap-1">
              <button
                onClick={refreshMaterials}
                className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded transition-colors"
                title="刷新"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowAddForm(!showAddForm)}
                className={`p-1.5 rounded transition-colors ${
                  showAddForm
                    ? 'text-red-400 hover:text-red-300 hover:bg-red-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                }`}
                title={showAddForm ? '取消' : '新增材料'}
              >
                {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Info className="w-3 h-3" />
              合理范围: {formatDiffusion(DIFFUSION_MIN)} ~ {formatDiffusion(DIFFUSION_MAX)} m²/s
            </div>

            {showAddForm && (
              <form onSubmit={handleSubmit} className="space-y-3 p-3 bg-slate-800/50 rounded-lg border border-slate-700">
                <div className="text-xs font-medium text-slate-300">新增材料</div>

                {formError && (
                  <div className="text-xs px-2 py-1 bg-red-500/20 text-red-400 rounded border border-red-500/30">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">材料ID *</label>
                    <input
                      type="text"
                      value={form.id}
                      onChange={(e) => setForm({ ...form, id: e.target.value })}
                      placeholder="如: custom_01"
                      className="w-full px-2 py-1.5 bg-slate-900 border border-slate-600 rounded text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-slate-400">名称 *</label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="如: 自定义材料"
                      className="w-full px-2 py-1.5 bg-slate-900 border border-slate-600 rounded text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400">扩散系数 α (m²/s) *</label>
                  <input
                    type="number"
                    step="any"
                    value={form.diffusionCoefficient}
                    onChange={(e) => setForm({ ...form, diffusionCoefficient: e.target.value })}
                    placeholder="如: 0.00005"
                    className={`w-full px-2 py-1.5 bg-slate-900 border rounded text-xs text-slate-100 focus:outline-none focus:ring-1 ${
                      showRangeWarning
                        ? 'border-yellow-500 focus:ring-yellow-500'
                        : 'border-slate-600 focus:ring-purple-500'
                    }`}
                  />
                  {showRangeWarning && (
                    <div className="text-xs px-2 py-1 bg-yellow-500/20 text-yellow-400 rounded border border-yellow-500/30 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      超出合理范围，将标记为待确认
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400">描述</label>
                  <input
                    type="text"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="材料简要描述"
                    className="w-full px-2 py-1.5 bg-slate-900 border border-slate-600 rounded text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400">适用场景 *</label>
                  <input
                    type="text"
                    value={form.applicationScenario}
                    onChange={(e) => setForm({ ...form, applicationScenario: e.target.value })}
                    placeholder="如: 高温环境、建筑保温等"
                    className="w-full px-2 py-1.5 bg-slate-900 border border-slate-600 rounded text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-slate-400">来源备注 *</label>
                  <input
                    type="text"
                    value={form.sourceRemark}
                    onChange={(e) => setForm({ ...form, sourceRemark: e.target.value })}
                    placeholder="如: 实验测量、文献参考等"
                    className="w-full px-2 py-1.5 bg-slate-900 border border-slate-600 rounded text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 py-1.5 bg-purple-500 hover:bg-purple-400 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium rounded transition-colors"
                  >
                    {isSubmitting ? '提交中...' : '确认添加'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddForm(false);
                      setForm(initialForm);
                      setFormError(null);
                    }}
                    className="py-1.5 px-3 bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs font-medium rounded transition-colors"
                  >
                    取消
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-400">材料列表</div>
              {materials.map((material) => {
                const statusInfo = getStatusLabel(material.status);
                const isLoading = actionLoading === material.id;
                const isSelected = materialId === material.id && material.status !== 'disabled';

                return (
                  <div
                    key={material.id}
                    className={`p-2 rounded-lg border transition-all ${
                      isSelected
                        ? 'bg-purple-500/20 border-purple-500/50'
                        : material.status === 'disabled'
                        ? 'bg-slate-800/30 border-slate-700/50 opacity-60'
                        : 'bg-slate-800/50 border-slate-700 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium text-slate-200 truncate">
                            {material.name}
                          </span>
                          <span className={`text-xs px-1.5 py-0.5 rounded border ${statusInfo.className}`}>
                            {statusInfo.text}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          α = {formatDiffusion(material.diffusionCoefficient)}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 truncate">
                          {material.applicationScenario}
                        </div>
                      </div>
                      <div className="flex gap-0.5">
                        {material.status !== 'disabled' && (
                          <button
                            onClick={() => setMaterialId(material.id)}
                            className={`p-1 rounded transition-colors ${
                              isSelected
                                ? 'bg-purple-500 text-white'
                                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
                            }`}
                            title="选择此材料"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {material.status === 'pending' && (
                          <button
                            onClick={() => handleApprove(material.id)}
                            disabled={isLoading}
                            className="p-1 text-green-400 hover:text-green-300 hover:bg-green-500/20 rounded transition-colors disabled:opacity-50"
                            title="确认通过"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {material.status === 'disabled' ? (
                          <button
                            onClick={() => handleEnable(material.id)}
                            disabled={isLoading}
                            className="p-1 text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 rounded transition-colors disabled:opacity-50"
                            title="启用"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => handleDisable(material.id)}
                            disabled={isLoading}
                            className="p-1 text-orange-400 hover:text-orange-300 hover:bg-orange-500/20 rounded transition-colors disabled:opacity-50"
                            title="停用"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(material.id)}
                          disabled={isLoading}
                          className="p-1 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded transition-colors disabled:opacity-50"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {material.status === 'pending' && (
                      <div className="mt-1.5 text-xs px-2 py-1 bg-yellow-500/10 text-yellow-400 rounded border border-yellow-500/20 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        扩散系数超出合理范围，请审核确认
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-400">
              <span>扩散系数 α</span>
              <span className="font-mono">{formatDiffusion(diffusionCoefficient)}</span>
            </div>
            <input
              type="range"
              min="0.00000001"
              max="0.0002"
              step="0.00000001"
              value={diffusionCoefficient}
              onChange={(e) => setDiffusionCoefficient(Number(e.target.value))}
              className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
            />
          </div>

          {currentMaterial && (
            <div className="space-y-1 pt-2 border-t border-slate-700">
              {currentMaterial.description && (
                <p className="text-xs text-slate-500 italic">
                  {currentMaterial.description}
                </p>
              )}
              <p className="text-xs text-slate-400">
                <span className="text-slate-500">适用场景：</span>{currentMaterial.applicationScenario}
              </p>
              <p className="text-xs text-slate-400">
                <span className="text-slate-500">来源：</span>{currentMaterial.sourceRemark}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-green-400" />
            模拟控制
          </h3>
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>总迭代步数</span>
                <span className="font-mono">{totalSteps}</span>
              </div>
              <input
                type="range"
                min="100"
                max="2000"
                step="100"
                value={totalSteps}
                onChange={(e) => setTotalSteps(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-green-500"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>播放速度 (步/秒)</span>
                <span className="font-mono">{playbackSpeed}</span>
              </div>
              <input
                type="range"
                min="5"
                max="120"
                value={playbackSpeed}
                onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-green-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <Thermometer className="w-4 h-4 text-cyan-400" />
            温度显示范围
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>最小值</span>
                <span className="font-mono">{minTemp}°</span>
              </div>
              <input
                type="range"
                min="-50"
                max="50"
                value={minTemp}
                onChange={(e) => setTempRange(Number(e.target.value), maxTemp)}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>最大值</span>
                <span className="font-mono">{maxTemp}°</span>
              </div>
              <input
                type="range"
                min="50"
                max="500"
                step="10"
                value={maxTemp}
                onChange={(e) => setTempRange(minTemp, Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <Flame className="w-4 h-4 text-red-400" />
            绘制工具
          </h3>
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                onClick={() => setDrawMode('heat')}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${
                  drawMode === 'heat'
                    ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                加热
              </button>
              <button
                onClick={() => setDrawMode('erase')}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all ${
                  drawMode === 'erase'
                    ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                冷却
              </button>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>画笔大小</span>
                <span className="font-mono">{brushSize}</span>
              </div>
              <input
                type="range"
                min="1"
                max="8"
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-red-500"
              />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-400">
                <span>画笔温度</span>
                <span className="font-mono">{brushTemperature}°C</span>
              </div>
              <input
                type="range"
                min="50"
                max="300"
                step="5"
                value={brushTemperature}
                onChange={(e) => setBrushTemperature(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-red-500"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConfigPanel;
