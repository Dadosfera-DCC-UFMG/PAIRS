create table regiao_do_brasil
(
    codigo_da_regiao_do_brasil serial
        primary key,
    regiao_do_brasil           text
);

create unique index idx_regiao_brasil_codigo
    on regiao_do_brasil (codigo_da_regiao_do_brasil);

create table unidade_federativa
(
    codigo_da_unidade_federativa serial
        primary key,
    unidade_federativa           text,
    sigla_unidade_federativa     text,
    regiao_do_brasil_id          text
);

create unique index idx_uf_codigo
    on unidade_federativa (codigo_da_unidade_federativa);

create index idx_uf_sigla
    on unidade_federativa (sigla_unidade_federativa);

create index idx_uf_regiao_pais_fk
    on unidade_federativa (regiao_do_brasil_id);

create table macrorregiao_de_saude
(
    codigo_macrorregiao_de_saude serial
        primary key,
    macrorregiao_de_saude        text,
    unidade_federativa_id        text
);

create unique index idx_macrorregiao_codigo
    on macrorregiao_de_saude (codigo_macrorregiao_de_saude);

create index idx_macrorregiao_uf_fk
    on macrorregiao_de_saude (unidade_federativa_id);

create table regiao_de_saude
(
    codigo_da_regiao_de_saude serial
        primary key,
    regiao_de_saude           text,
    macrorregiao_de_saude_id  text
);

create unique index idx_regiao_saude_codigo
    on regiao_de_saude (codigo_da_regiao_de_saude);

create index idx_regiao_saude_macro_fk
    on regiao_de_saude (macrorregiao_de_saude_id);

create table municipio
(
    codigo_do_municipio serial
        primary key,
    municipio           text,
    sigla_uf            text,
    populacao           integer,
    regiao_de_saude_id  text
);

create unique index idx_municipio_codigo
    on municipio (codigo_do_municipio);

create index idx_municipio_nome
    on municipio (municipio);

create index idx_municipio_regiao_saude_fk
    on municipio (regiao_de_saude_id);

create table mantenedora
(
    mantenedora_id   serial
        primary key,
    cnpj_mantenedora text,
    nome_mantenedora text,
    municipio_id     integer
);

create unique index idx_mantenedora_cnpj
    on mantenedora (cnpj_mantenedora);

create index idx_mantenedora_municipio_fk
    on mantenedora (municipio_id);

create table endereco
(
    endereco_id          serial
        primary key,
    cep                  text,
    logradouro           text,
    numero_do_logradouro text,
    bairro               text,
    latitude             numeric(20, 4),
    longitude            numeric(20, 4),
    municipio_id         integer,
    complemento          text
);

create unique index idx_endereco_chave_negocio
    on endereco (cep, logradouro, numero_do_logradouro);

create index idx_endereco_municipio_fk
    on endereco (municipio_id);

create index idx_endereco_coords_nulos
    on endereco (endereco_id)
    where ((latitude IS NULL) OR (longitude IS NULL));

create table instituicao
(
    codigo_cnes                     text,
    codigo_unidade                  text,
    cnpj_instituicao                text,
    nome_instituicao                text,
    razao_social                    text,
    tipo_de_gestao                  text,
    codigo_tipo_unidade             text,
    codigo_da_natureza_juridica     text,
    codigo_natureza_organizacao     text,
    descricao_da_natureza_juridica  text,
    codigo_nivel_hierarquia         text,
    descricao_nivel_hierarquia      text,
    codigo_esfera_administrativa    text,
    descricao_esfera_administrativa text,
    codigo_atividade                text,
    codigo_turno_atendimento        text,
    descricao_turno_atendimento     text,
    motivo_da_desabilitacao         text,
    telefone                        text,
    email                           text,
    tem_centro_cirurgico            text,
    tem_centro_obstetrico           text,
    tem_centro_neonatal             text,
    atendimento_hospitalar          text,
    tem_servico_apoio               text,
    atendimento_ambulatorial        text,
    atendimento_sus                 text,
    origem_registro                 text,
    mantenedora_id                  integer,
    endereco_id                     integer,
    instituicao_id                  serial
        primary key,
    descricao_tipo_unidade          text
);

create unique index idx_instituicao_codigo_cnes
    on instituicao (codigo_cnes);

create index idx_instituicao_endereco_fk
    on instituicao (endereco_id);

create index idx_instituicao_mantenedora_fk
    on instituicao (mantenedora_id);

create index idx_instituicao_tipo_unidade_ativo
    on instituicao (codigo_tipo_unidade)
    where (motivo_da_desabilitacao IS NULL);

create index idx_instituicao_gestao_natureza_ativo
    on instituicao (tipo_de_gestao, codigo_da_natureza_juridica)
    where (motivo_da_desabilitacao IS NULL);

create index idx_instituicao_cnpj
    on instituicao (cnpj_instituicao);

create index idx_instituicao_nome_lower
    on instituicao (lower(nome_instituicao));

create table catmat
(
    catmat_id        serial
        primary key,
    codigo_catmat    text,
    descricao_catmat text
);

create unique index idx_catmat_codigo
    on catmat (codigo_catmat);

create table produto
(
    produto_id    serial
        primary key,
    anvisa        text,
    generico      text,
    codigo_catmat text,
    catmat_id     integer
);

create unique index idx_produto_chave_negocio
    on produto (catmat_id, anvisa, generico);

create index idx_produto_catmat_fk
    on produto (catmat_id);

create index idx_produto_generico_upper
    on produto (upper(generico));

create table fornecedor
(
    fornecedor_id   serial
        primary key,
    cnpj_fornecedor text,
    nome_fornecedor text
);

create unique index idx_fornecedor_cnpj
    on fornecedor (cnpj_fornecedor);

create table fabricante
(
    fabricante_id   serial
        primary key,
    cnpj_fabricante text,
    nome_fabricante text
);

create unique index idx_fabricante_cnpj
    on fabricante (cnpj_fabricante);

create table mantenedora_compra_produto
(
    mantenedora_compra_produto_id serial
        primary key,
    data_de_compra                date,
    data_de_insercao              date,
    modalidade_de_compra          text,
    capacidade                    numeric(20, 4),
    unidade_de_medida             text,
    tipo_da_compra                text,
    quantidade_de_itens           numeric(20, 4),
    preco_unitario                numeric(20, 4),
    preco_total                   numeric(20, 4),
    fornecedor_id                 integer,
    fabricante_id                 integer,
    produto_id                    integer,
    mantenedora_id                integer
);

create index idx_mcp_data_compra
    on mantenedora_compra_produto (data_de_compra desc);

create index idx_mcp_fornecedor_data_covering
    on mantenedora_compra_produto (fornecedor_id asc, data_de_compra desc) include (preco_total, quantidade_de_itens);

create index idx_mcp_produto_data_covering
    on mantenedora_compra_produto (produto_id asc, data_de_compra desc) include (quantidade_de_itens, preco_unitario, preco_total, fabricante_id);

create index idx_mcp_fabricante_fk
    on mantenedora_compra_produto (fabricante_id);

create index idx_mcp_mantenedora_fk
    on mantenedora_compra_produto (mantenedora_id);

create index idx_mcp_precos_completos
    on mantenedora_compra_produto (produto_id, data_de_compra)
    where ((preco_total IS NOT NULL) AND (preco_unitario IS NOT NULL) AND (quantidade_de_itens IS NOT NULL));

create table leitos
(
    leitos_id                             serial
        primary key,
    data_de_competencia                   date,
    quantidade_leitos_gerais              integer,
    quantidade_leitos_sus                 integer,
    quantidade_leitos_uti                 integer,
    quantidade_leitos_uti_sus             integer,
    quantidade_leitos_uti_adulto          integer,
    quantidade_leitos_uti_sus_adulto      integer,
    quantidade_leitos_uti_pediatrico      integer,
    quantidade_leitos_uti_sus_pediatrico  integer,
    quantidade_leitos_uti_neonatal        integer,
    quantidade_leitos_uti_sus_neonatal    integer,
    quantidade_leitos_uti_queimado        integer,
    quantidade_leitos_uti_sus_queimado    integer,
    quantidade_leitos_uti_coronariana     integer,
    quantidade_leitos_uti_sus_coronariana integer,
    instituicao_id                        integer
);

create index idx_leitos_inst_data_covering
    on leitos (instituicao_id asc, data_de_competencia desc) include (quantidade_leitos_gerais, quantidade_leitos_sus, quantidade_leitos_uti, quantidade_leitos_uti_sus, quantidade_leitos_uti_adulto, quantidade_leitos_uti_sus_adulto, quantidade_leitos_uti_pediatrico, quantidade_leitos_uti_sus_pediatrico, quantidade_leitos_uti_neonatal, quantidade_leitos_uti_sus_neonatal, quantidade_leitos_uti_queimado, quantidade_leitos_uti_sus_queimado, quantidade_leitos_uti_coronariana, quantidade_leitos_uti_sus_coronariana);

create index idx_leitos_gerais_not_null
    on leitos (quantidade_leitos_gerais desc, instituicao_id asc)
    where (quantidade_leitos_gerais IS NOT NULL);

create index idx_leitos_data_competencia
    on leitos (data_de_competencia desc);

create table instituicao_estoca_produto
(
    instituicao_estoca_produto_id  serial
        primary key,
    data_de_posicao_no_estoque     date,
    quantidade_do_item_em_estoque  numeric(20, 4),
    numero_do_lote                 text,
    data_de_validade               timestamp with time zone,
    tipo_do_produto                text,
    sigla_do_programa_de_saude     text,
    descricao_do_programa_de_saude text,
    sigla_do_sistema_de_origem     text,
    instituicao_id                 integer,
    produto_id                     integer
);

create index idx_iep_inst_prod_data
    on instituicao_estoca_produto (instituicao_id asc, produto_id asc, data_de_posicao_no_estoque desc);

create index idx_iep_instituicao_produto
    on instituicao_estoca_produto (instituicao_id, produto_id);

create index idx_iep_produto_fk
    on instituicao_estoca_produto (produto_id);

create index idx_iep_validade_positivo
    on instituicao_estoca_produto (data_de_validade)
    where ((data_de_validade IS NOT NULL) AND (quantidade_do_item_em_estoque > (0)::numeric));

create index idx_iep_inst_data_positivo
    on instituicao_estoca_produto (instituicao_id asc, data_de_posicao_no_estoque desc)
    where (quantidade_do_item_em_estoque > (0)::numeric);

create materialized view mv_leitos_mais_recente as
SELECT DISTINCT ON (leitos.instituicao_id) leitos.instituicao_id,
                                           leitos.data_de_competencia,
                                           leitos.quantidade_leitos_gerais,
                                           leitos.quantidade_leitos_sus,
                                           leitos.quantidade_leitos_uti,
                                           leitos.quantidade_leitos_uti_sus,
                                           leitos.quantidade_leitos_uti_adulto,
                                           leitos.quantidade_leitos_uti_sus_adulto,
                                           leitos.quantidade_leitos_uti_pediatrico,
                                           leitos.quantidade_leitos_uti_sus_pediatrico,
                                           leitos.quantidade_leitos_uti_neonatal,
                                           leitos.quantidade_leitos_uti_sus_neonatal,
                                           leitos.quantidade_leitos_uti_queimado,
                                           leitos.quantidade_leitos_uti_sus_queimado,
                                           leitos.quantidade_leitos_uti_coronariana,
                                           leitos.quantidade_leitos_uti_sus_coronariana
FROM leitos
ORDER BY leitos.instituicao_id, leitos.data_de_competencia DESC;

create unique index mv_leitos_mais_recente_instituicao_id_idx
    on mv_leitos_mais_recente (instituicao_id);

create index mv_leitos_mais_recente_quantidade_leitos_gerais_idx
    on mv_leitos_mais_recente (quantidade_leitos_gerais desc)
    where (quantidade_leitos_gerais IS NOT NULL);

create materialized view mv_estoque_mais_recente as
SELECT DISTINCT ON (instituicao_estoca_produto.instituicao_id, instituicao_estoca_produto.produto_id) instituicao_estoca_produto.instituicao_id,
                                                                                                      instituicao_estoca_produto.produto_id,
                                                                                                      instituicao_estoca_produto.data_de_posicao_no_estoque,
                                                                                                      instituicao_estoca_produto.quantidade_do_item_em_estoque,
                                                                                                      instituicao_estoca_produto.data_de_validade,
                                                                                                      instituicao_estoca_produto.numero_do_lote,
                                                                                                      instituicao_estoca_produto.tipo_do_produto,
                                                                                                      instituicao_estoca_produto.sigla_do_programa_de_saude,
                                                                                                      instituicao_estoca_produto.descricao_do_programa_de_saude,
                                                                                                      instituicao_estoca_produto.sigla_do_sistema_de_origem
FROM instituicao_estoca_produto
ORDER BY instituicao_estoca_produto.instituicao_id, instituicao_estoca_produto.produto_id,
         instituicao_estoca_produto.data_de_posicao_no_estoque DESC;

create unique index mv_estoque_mais_recente_instituicao_id_produto_id_idx
    on mv_estoque_mais_recente (instituicao_id, produto_id);

create index mv_estoque_mais_recente_data_de_validade_idx
    on mv_estoque_mais_recente (data_de_validade)
    where ((data_de_validade IS NOT NULL) AND (quantidade_do_item_em_estoque > (0)::numeric));

create index mv_estoque_mais_recente_instituicao_id_idx
    on mv_estoque_mais_recente (instituicao_id)
    where (quantidade_do_item_em_estoque > (0)::numeric);

create view v_endereco_completo
            (endereco_id, cep, logradouro, numero_do_logradouro, bairro, complemento, latitude, longitude, municipio_id,
             codigo_do_municipio, municipio, populacao, codigo_da_unidade_federativa, unidade_federativa,
             sigla_unidade_federativa, codigo_da_regiao_do_brasil, regiao_do_brasil, codigo_da_regiao_de_saude,
             regiao_de_saude, codigo_macrorregiao_de_saude, macrorregiao_de_saude)
as
SELECT e.endereco_id,
       e.cep,
       e.logradouro,
       e.numero_do_logradouro,
       e.bairro,
       e.complemento,
       e.latitude,
       e.longitude,
       e.municipio_id,
       m.codigo_do_municipio,
       m.municipio,
       m.populacao,
       uf.codigo_da_unidade_federativa,
       uf.unidade_federativa,
       uf.sigla_unidade_federativa,
       rb.codigo_da_regiao_do_brasil,
       rb.regiao_do_brasil,
       rs.codigo_da_regiao_de_saude,
       rs.regiao_de_saude,
       macro.codigo_macrorregiao_de_saude,
       macro.macrorregiao_de_saude
FROM endereco e
         JOIN municipio m ON m.codigo_do_municipio::text = e.municipio_id::text
         JOIN regiao_de_saude rs ON rs.codigo_da_regiao_de_saude::text = m.regiao_de_saude_id
         JOIN macrorregiao_de_saude macro ON macro.codigo_macrorregiao_de_saude::text = rs.macrorregiao_de_saude_id
         JOIN unidade_federativa uf ON uf.codigo_da_unidade_federativa::text = macro.unidade_federativa_id
         JOIN regiao_do_brasil rb ON rb.codigo_da_regiao_do_brasil::text = uf.regiao_do_brasil_id;

create view v_produto_completo (produto_id, catmat_id, anvisa, generico, codigo_catmat, descricao_catmat) as
SELECT p.produto_id,
       p.catmat_id,
       p.anvisa,
       p.generico,
       c.codigo_catmat,
       c.descricao_catmat
FROM produto p
         JOIN catmat c ON c.catmat_id = p.catmat_id;


