
const nodemailer = require("nodemailer");

// Configura o envio de e-mails pelo Gmail
const transportador = nodemailer.createTransport({
    service: "gmail",

    auth: {
        user: process.env.EMAIL_USUARIO,
        pass: process.env.EMAIL_SENHA
    }
});

// Função que envia o link de recuperação
const enviarEmailRecuperacao = async (email, link) => {

    // Define os dados da mensagem
    const mensagem = {
        from: process.env.EMAIL_USUARIO,
        to: email,
        subject: "Lila's - Recuperação de senha",

        text:
            "Olá!\n\n" +
            "Recebemos uma solicitação para redefinir sua senha.\n\n" +
            "Acesse o link abaixo:\n" +
            link + "\n\n" +
            "O link é válido por 15 minutos.\n\n" +
            "Se você não solicitou a recuperação, ignore este e-mail.\n\n" +
            "Lila's Pão de Mel"
    };

    // Envia o e-mail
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
