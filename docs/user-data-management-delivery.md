# 用户数据管理交付说明

## 任务范围

对应“用户数据管理”要求：

- 用户只能查看和管理自己的数据集、模型、帖子和回复，不能通过修改 URL 或资源 ID 访问他人的私有数据。
- 用户可以新建、编辑和删除自己的内容；模型市场资源创建后默认私有，主动发布后才公开。
- 删除数据集、图片或模型时，数据库记录和实际文件必须一起删除。
- 文件管理方式统一记录文件归属、资源类型、资源 ID、存储后端和存储路径，后续可从本地存储切换到华为云 OBS。

## 已完成能力

1. 数据集权限：数据集详情、图片列表、标注、导出、编辑和删除均校验用户拥有者或项目权限。
2. 模型权限：模型列表、下载和删除均按 `owner_id` 隔离，其他用户无法通过模型 ID 下载或删除。
3. 数据集编辑：新增 `PATCH /api/datasets/{dataset_id}`，支持用户修改自己的数据集名称和标签配置。
4. 图片删除：新增 `DELETE /api/datasets/{dataset_id}/images/{image_id}`，同步删除图片记录、标注任务、资源文件记录和实际文件。
5. 统一文件记录：上传数据集图片和模型时写入 `resource_files`，记录 `owner_id`、`resource_type`、`resource_id`、`storage_backend`、`storage_key` 等信息。
6. 市场/社区权限：市场资源默认 `private/draft`，发布后才公开；帖子和回复只能由作者或管理员编辑、删除。
7. 数据集导出：`format=coco` 返回真实 COCO `images/categories/annotations` 结构，不再返回占位 `stub`。
8. 训练格式导出：`format=yolo` 输出归一化检测框/多边形标签，`format=voc` 输出 Pascal VOC XML。
9. 数据集归档下载：增加 `download=true`，生成包含真实图片和标注的 ZIP；图片读取统一支持本地文件与 OBS，不在路由中绑定具体存储目录。

## 验收方式

自动化测试覆盖以下场景：

- 用户只能看到自己的数据集和模型。
- 其他用户不能读取、下载、编辑或删除私有资源。
- 删除模型时同步删除文件和资源文件记录。
- 删除数据集时同步删除全部图片文件和资源文件记录。
- 删除单张图片时同步删除图片记录、标注任务、资源文件记录和实际文件。
- 编辑数据集仅允许资源拥有者执行。
- COCO 导出包含图片尺寸、类别、bbox、面积和 annotation ID。
- YOLO 导出包含类别索引、归一化坐标、训练/验证/测试目录和 `data.yaml`。
- VOC 导出包含 XML、`JPEGImages` 和 `ImageSets/Main`，XML 图片名与归档文件一致。
- ZIP 下载包含实际图片文件，下载权限沿用数据集读取权限。

建议验证命令：

```bash
python -m pytest backend/tests/test_datasets.py backend/tests/test_models.py backend/tests/test_marketplace.py
pre-commit run --all-files
docker compose build api
```
