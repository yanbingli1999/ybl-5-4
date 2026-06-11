import { Router, type Request, type Response } from 'express';
import fileService from '../services/fileService.js';
import type { Material, ExperimentConfig } from '../../shared/types.js';

const router = Router();
const MATERIALS_FILE = fileService.getPath('materials.json');
const EXPERIMENTS_DIR = fileService.getPath('experiments');

const DIFFUSION_MIN = 1e-8;
const DIFFUSION_MAX = 2e-4;

async function checkMaterialReferences(materialId: string): Promise<ExperimentConfig[]> {
  const experiments = await fileService.listJsonFiles<ExperimentConfig>(EXPERIMENTS_DIR);
  return experiments.filter(exp => exp.materialId === materialId);
}

function validateMaterialData(data: Partial<Material>): { valid: boolean; error?: string } {
  if (!data.name || data.name.trim().length === 0) {
    return { valid: false, error: '材料名称不能为空' };
  }
  if (data.diffusionCoefficient === undefined || data.diffusionCoefficient === null) {
    return { valid: false, error: '扩散系数不能为空' };
  }
  if (typeof data.diffusionCoefficient !== 'number' || isNaN(data.diffusionCoefficient)) {
    return { valid: false, error: '扩散系数必须是有效的数字' };
  }
  if (data.diffusionCoefficient <= 0) {
    return { valid: false, error: '扩散系数必须大于0' };
  }
  if (!data.applicationScenario || data.applicationScenario.trim().length === 0) {
    return { valid: false, error: '适用场景不能为空' };
  }
  if (!data.sourceRemark || data.sourceRemark.trim().length === 0) {
    return { valid: false, error: '来源备注不能为空' };
  }
  return { valid: true };
}

function isDiffusionCoefficientInRange(value: number): boolean {
  return value >= DIFFUSION_MIN && value <= DIFFUSION_MAX;
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE);
    res.json({ success: true, data: materials || [] });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load materials' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE);
    const material = materials?.find(m => m.id === req.params.id);
    if (!material) {
      return res.status(404).json({ success: false, error: 'Material not found' });
    }
    res.json({ success: true, data: material });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to load material' });
  }
});

router.get('/:id/references', async (req: Request, res: Response) => {
  try {
    const references = await checkMaterialReferences(req.params.id);
    res.json({ success: true, data: { hasReferences: references.length > 0, references } });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to check material references' });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE) || [];
    const data = req.body;

    const validation = validateMaterialData(data);
    if (!validation.valid) {
      return res.status(400).json({ success: false, error: validation.error });
    }

    if (!data.id || data.id.trim().length === 0) {
      return res.status(400).json({ success: false, error: '材料ID不能为空' });
    }

    if (materials.some(m => m.id === data.id)) {
      return res.status(400).json({ success: false, error: '材料ID已存在' });
    }

    const now = Date.now();
    const status = isDiffusionCoefficientInRange(data.diffusionCoefficient) ? 'approved' : 'pending';

    const newMaterial: Material = {
      id: data.id,
      name: data.name.trim(),
      diffusionCoefficient: data.diffusionCoefficient,
      description: data.description || '',
      applicationScenario: data.applicationScenario.trim(),
      sourceRemark: data.sourceRemark.trim(),
      status,
      createdAt: now,
      updatedAt: now,
    };

    materials.push(newMaterial);
    await fileService.writeJsonFile(MATERIALS_FILE, materials);
    res.json({ success: true, data: newMaterial, warning: status === 'pending' ? '扩散系数超出合理范围，已标记为待确认' : undefined });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to create material' });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE) || [];
    const index = materials.findIndex(m => m.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ success: false, error: 'Material not found' });
    }

    const data = req.body;

    if (data.name !== undefined && data.name.trim().length === 0) {
      return res.status(400).json({ success: false, error: '材料名称不能为空' });
    }
    if (data.diffusionCoefficient !== undefined) {
      if (typeof data.diffusionCoefficient !== 'number' || isNaN(data.diffusionCoefficient)) {
        return res.status(400).json({ success: false, error: '扩散系数必须是有效的数字' });
      }
      if (data.diffusionCoefficient <= 0) {
        return res.status(400).json({ success: false, error: '扩散系数必须大于0' });
      }
    }
    if (data.applicationScenario !== undefined && data.applicationScenario.trim().length === 0) {
      return res.status(400).json({ success: false, error: '适用场景不能为空' });
    }
    if (data.sourceRemark !== undefined && data.sourceRemark.trim().length === 0) {
      return res.status(400).json({ success: false, error: '来源备注不能为空' });
    }

    const updated = { ...materials[index], ...data, updatedAt: Date.now() };

    if (data.diffusionCoefficient !== undefined) {
      updated.status = isDiffusionCoefficientInRange(data.diffusionCoefficient) ? 'approved' : 'pending';
    }

    materials[index] = updated;
    await fileService.writeJsonFile(MATERIALS_FILE, materials);
    res.json({
      success: true,
      data: materials[index],
      warning: updated.status === 'pending' ? '扩散系数超出合理范围，已标记为待确认' : undefined
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update material' });
  }
});

router.post('/:id/disable', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE) || [];
    const index = materials.findIndex(m => m.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ success: false, error: 'Material not found' });
    }

    if (materials[index].status === 'disabled') {
      return res.status(400).json({ success: false, error: '材料已处于停用状态' });
    }

    materials[index] = {
      ...materials[index],
      status: 'disabled',
      updatedAt: Date.now(),
    };

    await fileService.writeJsonFile(MATERIALS_FILE, materials);
    res.json({ success: true, data: materials[index] });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to disable material' });
  }
});

router.post('/:id/approve', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE) || [];
    const index = materials.findIndex(m => m.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ success: false, error: 'Material not found' });
    }

    if (materials[index].status !== 'pending') {
      return res.status(400).json({ success: false, error: '材料不处于待确认状态' });
    }

    materials[index] = {
      ...materials[index],
      status: 'approved',
      updatedAt: Date.now(),
    };

    await fileService.writeJsonFile(MATERIALS_FILE, materials);
    res.json({ success: true, data: materials[index] });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to approve material' });
  }
});

router.post('/:id/enable', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE) || [];
    const index = materials.findIndex(m => m.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ success: false, error: 'Material not found' });
    }

    if (materials[index].status !== 'disabled') {
      return res.status(400).json({ success: false, error: '材料未处于停用状态' });
    }

    const newStatus = isDiffusionCoefficientInRange(materials[index].diffusionCoefficient) ? 'approved' : 'pending';

    materials[index] = {
      ...materials[index],
      status: newStatus,
      updatedAt: Date.now(),
    };

    await fileService.writeJsonFile(MATERIALS_FILE, materials);
    res.json({ success: true, data: materials[index] });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to enable material' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const materials = await fileService.readJsonFile<Material[]>(MATERIALS_FILE) || [];
    const material = materials.find(m => m.id === req.params.id);

    if (!material) {
      return res.status(404).json({ success: false, error: 'Material not found' });
    }

    const references = await checkMaterialReferences(req.params.id);
    if (references.length > 0) {
      return res.status(400).json({
        success: false,
        error: '该材料已被实验引用，无法直接删除，请先停用材料',
        data: {
          referencedBy: references.map(exp => ({ id: exp.id, name: exp.name }))
        }
      });
    }

    const filtered = materials.filter(m => m.id !== req.params.id);
    await fileService.writeJsonFile(MATERIALS_FILE, filtered);
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to delete material' });
  }
});

export default router;
