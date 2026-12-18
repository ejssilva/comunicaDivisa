# Desenvolvimento local

O projeto possui um modo de autenticação local destinado exclusivamente ao desenvolvimento. Ele cria o usuário `Servidor Local` com perfil administrativo para permitir a navegação e os testes dos módulos sem depender do OAuth externo.

Na raiz do projeto, crie ou edite `.env.local` com:

```env
DEV_AUTH_ENABLED=true
VITE_DEV_AUTH_ENABLED=true
```

Mantenha também as variáveis necessárias ao banco local, se o banco estiver sendo usado:

```env
DATABASE_URL=...
JWT_SECRET=...
```

O servidor só aceita o usuário local quando `NODE_ENV=development` e `DEV_AUTH_ENABLED=true`. Em produção, essa combinação é recusada porque a regra exige explicitamente `NODE_ENV=development`.

O script recomendado no Windows é:

```json
"dev": "cross-env NODE_ENV=development tsx watch server/_core/index.ts"
```

Depois de salvar `.env.local`, encerre qualquer servidor anterior com `Ctrl + C` e execute:

```powershell
pnpm dev
```

Acesse `http://localhost:3000/`. Para abrir a tela de login visual, use `http://localhost:3000/login`; ao clicar no botão, o modo local retorna para `/` sem abrir o OAuth.

Antes de publicar, remova `DEV_AUTH_ENABLED` e `VITE_DEV_AUTH_ENABLED` do ambiente de produção. O login publicado continuará usando o OAuth real.
