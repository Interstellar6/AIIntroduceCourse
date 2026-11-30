# 把 ga/lab 单独发布成一个仓库

默认情况下 `ga/lab/` 是 `AIIntroduceCourse` 仓库里的一个子目录——
学生 clone 整个课程仓库就能用，GitHub Pages 也会顺带把实验室发布到
`https://<你的用户名>.github.io/AIIntroduceCourse/ga/lab/playground/`。

如果你希望它有一个**独立**的仓库地址（比如想把它当作品集、或者单独布置作业），
按下面做。`ga/lab/` 是刻意做成自包含的：所有相对路径都在目录内部，没有任何外部依赖。

---

## 方案 A · 用 git subtree 切出来（保留历史）

在 `AIIntroduceCourse` 仓库的根目录下：

```bash
# 1. 在 GitHub 上先建一个空仓库，比如 ga/lab（不要勾选 README / .gitignore）
# 2. 把 ga/lab/ 的历史切成一个独立分支
git subtree split --prefix=ga/lab -b ga/lab-standalone

# 3. 推到新仓库
git push git@github.com:你的用户名/ga/lab.git ga/lab-standalone:main

# 4. 清理本地的临时分支
git branch -D ga/lab-standalone
```

之后 `ga/lab/` 有任何改动，重复第 2–3 步即可。

## 方案 B · 直接拷出来（不要历史）

```bash
# 假设你已经在 AIIntroduceCourse/ 里
mkdir -p ../ga/lab-standalone
rsync -av --exclude='.venv' --exclude='__pycache__' --exclude='.uv-cache' \
      ga/lab/ ../ga/lab-standalone/

cd ../ga/lab-standalone
git init
git add .
git commit -m "遗传算法动手实验室：初版"
git branch -M main
git remote add origin git@github.com:你的用户名/ga/lab.git
git push -u origin main
```

---

## 学生怎么用独立仓库

如果 `ga/lab` 是独立仓库，学生那边只要把 README 里的 clone 地址改掉：

```bash
git clone https://github.com/你的用户名/ga/lab.git
cd ga/lab
uv sync
```

`ga/lab/` 内部**没有**任何指向上级目录的代码依赖，所以单独放出来一样能跑。

唯一一处例外是文档站的两个页面
（`AIIntroduceCourse/ga/4-lab.html` 和 `ga/5-homework.html`）里指向本仓库的链接——
如果你改了仓库地址，把那两页里的 `https://github.com/Interstellar6/AIIntroduceCourse`
一并替换掉即可。

---

## 顺带发布在线实验室（GitHub Pages）

实验室是纯静态的，不需要构建：

1. 仓库 → **Settings** → **Pages**
2. Source 选 `Deploy from a branch`，分支选 `main`，目录选 `/ (root)`
3. 等一分钟，访问 `https://你的用户名.github.io/ga/lab/playground/`

> 注意：在线版能玩「遗传算法」和「学习率 / 温度」两个标签页，
> 也能加载演示数据。「回放我的实验」里的本地上传需要学生自己跑 Python
> 生成 JSON——这一步本来就得在本地做。

---

## 发布前检查清单

- [ ] `results/demo-log.js` 已提交（前端「加载演示数据」要用），
      其它 `results/*.json` / `*.js` 被 `.gitignore` 排除
- [ ] 没有提交 `.venv/`、`__pycache__/`、`.uv-cache/`
- [ ] 没有提交任何 API Key、个人路径、学号姓名
- [ ] `uv run python homework/tests/run.py --solution` 全绿
- [ ] 本地双击 `playground/index.html` 能正常打开
- [ ] `README.md` 里的仓库地址已经改成你自己的
