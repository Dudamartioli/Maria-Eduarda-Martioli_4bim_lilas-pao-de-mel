
const express = require("express");
const router = express.Router();

// Importa o controller de usuários
const usuarioController = require("../controllers/usuarioController");

// Importa a função que verifica o cookie
const verificarAutenticacao = require("../middlewares/autenticacao");

// Rota para cadastrar clientes
router.post("/cadastrar", usuarioController.cadastrar);
router.post("/confirmar-cadastro", usuarioController.confirmarCadastro);
router.post("/reenviar-codigo", usuarioController.reenviarCodigo);

// Rota para realizar login
router.post("/login", usuarioController.login);

// Rota para verificar o usuário logado
router.get("/verificar", verificarAutenticacao, usuarioController.verificar);

router.post("/alterar-senha", verificarAutenticacao, usuarioController.alterarSenha);

// Rota para sair da conta
router.post("/logout", usuarioController.logout);

const perfil = require("../controllers/perfilController");
router.get("/perfil", verificarAutenticacao, perfil.consultar);
router.post("/perfil", verificarAutenticacao, perfil.editar);
router.post("/perfil/confirmar", verificarAutenticacao, perfil.confirmar);

// Exporta as rotas
module.exports = router;
