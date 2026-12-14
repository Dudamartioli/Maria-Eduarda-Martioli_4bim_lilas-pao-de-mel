
const nodemailer = require("nodemailer");

// Configura o envio de e-mails pelo Gmail
const transportador = nodemailer.createTransport({
    service: "gmail",

    auth: {
        user: process.env.EMAIL_USUARIO,
        pass: process.env.EMAIL_SENHA
    }
});

// Escapa o link para uso seguro no atributo HTML do botão.
const escaparHtml = valor => String(valor).replace(/[&<>"']/g, caractere => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[caractere]));

// Envia o link de recuperação com a identidade visual da Lila's.
const enviarEmailRecuperacao = async (email, link) => {
    const linkSeguro = escaparHtml(link);
    const mensagem = {
        from: { name: "Lila's Pão de Mel", address: process.env.EMAIL_USUARIO },
        to: email,
        subject: "Lila's - Recuperação de senha",
        text: `Olá!\n\nRecebemos uma solicitação para redefinir sua senha.\n\nRedefina sua senha em: ${link}\n\nO link é válido por 15 minutos.\n\nSe você não solicitou a recuperação, ignore este e-mail.\n\nLila's Pão de Mel`,
        html: `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#FFE49A;font-family:Arial,sans-serif;color:#5C3A2E">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FFE49A"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#FFF3D1;border:1px solid #D6AA65;border-radius:24px;border-spacing:0">
<tr><td align="center" style="background-color:#5C3A2E;color:#FFE49A;padding:28px 18px;border-radius:23px 23px 0 0">
<div style="font-size:30px;font-weight:bold;font-style:italic">Lila's</div>
<div style="font-size:12px;letter-spacing:3px;margin-top:5px">PÃO DE MEL</div>
<div style="font-size:23px;font-weight:bold;margin-top:22px">Recuperação de senha</div>
</td></tr>
<tr><td align="center" style="padding:28px 22px">
<div style="font-size:30px;line-height:52px;width:58px;background-color:#FFE49A;border-radius:50%;margin:0 auto 16px">&#128274;</div>
<h2 style="font-size:22px;margin:0 0 12px;color:#5C3A2E">Esqueceu sua senha?</h2>
<p style="font-size:15px;line-height:1.7;margin:0 0 24px;color:#79553C">Recebemos uma solicitação para redefinir sua senha. Clique no botão abaixo para criar uma nova senha e voltar a acessar sua conta.</p>
<table role="presentation" cellspacing="0" cellpadding="0" width="100%"><tr><td align="center" bgcolor="#5C3A2E" style="border-radius:30px"><a href="${linkSeguro}" style="display:block;padding:16px 12px;border:1px solid #5C3A2E;border-radius:30px;background-color:#5C3A2E;color:#FFE49A;font-size:16px;font-weight:bold;text-decoration:none">Redefinir minha senha</a></td></tr></table>
<div style="margin-top:22px;padding:14px;background-color:#FFE49A;border-radius:14px;color:#5C3A2E;font-size:14px;line-height:1.6"><strong>Válido por 15 minutos</strong><br>Por segurança, não compartilhe este e-mail.</div>
<p style="font-size:13px;line-height:1.6;color:#79553C;margin:20px 0 0">Se você não solicitou a recuperação, pode ignorar esta mensagem. Sua senha continuará a mesma.</p>
</td></tr>
<tr><td align="center" style="border-top:1px solid #D6AA65;padding:18px;color:#79553C;font-size:13px;font-style:italic">Obrigada por adoçar seu dia com a Lila's! &#127855;</td></tr>
</table></td></tr></table></body></html>`
    };
    await transportador.sendMail(mensagem);
};

const enviarEmailCadastro = async (email, codigo) => {
    await transportador.sendMail({
        from: { name: "Lila's Pão de Mel", address: process.env.EMAIL_USUARIO },
        to: email,
        subject: "Lila's - Confirme seu cadastro",
        text: `Seu código de confirmação é ${codigo}. Válido por 10 minutos. Se não solicitou o cadastro, ignore esta mensagem.`,
        html: `<div style="background:#FFE49A;padding:24px;font-family:Arial,sans-serif;color:#5C3A2E"><div style="max-width:440px;margin:auto;background:#FFF3D1;border-radius:24px;overflow:hidden;text-align:center;border:1px solid #D6AA65"><div style="background:#5C3A2E;color:#FFE49A;padding:20px;font-size:24px;font-weight:bold">Lila's • Pão de Mel</div><div style="padding:24px"><h2>Confirme seu e-mail!</h2><p>Use o código abaixo na tela de cadastro.</p><div style="background:#FFE49A;border-radius:14px;padding:18px;font-size:30px;font-weight:bold;letter-spacing:8px">${codigo}</div><p>Válido por 10 minutos. Não compartilhe seu código.</p><p style="font-size:12px">Se não solicitou o cadastro, ignore este e-mail.</p></div></div></div>`
    });
};

async function enviarEmailRecibo(email, documento) {
    const resultado = await transportador.sendMail({
        from: {name: "Lila's Pão de Mel", address: process.env.EMAIL_USUARIO},
        to: email, subject: documento.subject, html: documento.html, text: documento.text
    });
    if (!resultado.accepted || !resultado.accepted.length) throw new Error('E-mail não aceito pelo servidor.');
}

// Exporta a função
module.exports = {
    enviarEmailRecuperacao,
    enviarEmailCadastro,
    enviarEmailRecibo
};
